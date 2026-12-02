import { GoogleGenAI, Type } from '@google/genai';
import type { ChatMessage, Subject } from '../src/types.ts';

let cachedClient: GoogleGenAI | null = null;

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'Hệ thống AI chưa có khóa GEMINI_API_KEY hợp lệ. Đội kỹ thuật vui lòng kiểm tra Settings > Secrets.'
    );
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedClient;
}

const MODEL_ID = 'gemini-4-hydrogen';

function parseDataUrl(dataUrl: string): { mimeType: string; data: string } | null {
  const match = /^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!match) return null;
  const mimeType = match[1] === 'image/jpg' ? 'image/jpeg' : match[1];
  const byteLength = Math.floor((match[2].length * 3) / 4);
  if (byteLength > 4 * 1024 * 1024) {
    throw new Error('Ảnh bài tập vượt quá giới hạn 4MB. Vui lòng chọn ảnh gọn hơn.');
  }
  return { mimeType, data: match[2] };
}

function formatHistoryContext(messages: ChatMessage[]): string {
  const recent = messages.slice(-10);
  if (recent.length === 0) return 'Chưa có lịch sử trước đó.';
  return recent
    .map((m) => {
      const tag = m.role === 'user' ? 'Học sinh' : 'ThinkBridge AI';
      const note = m.imageDataUrl ? ' [Có đính kèm ảnh bài tập]' : '';
      return `${tag}${note}: ${m.content}`;
    })
    .join('\n');
}

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<T>((_, reject) => {
        timer = setTimeout(() => {
          reject(new Error('AI phản hồi quá lâu. Vui lòng thử gửi lại sau vài giây.'));
        }, ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function mapAiError(err: unknown): Error {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('GEMINI_API_KEY') || msg.includes('API_KEY_INVALID') || msg.includes('403')) {
    return new Error(
      'Khóa AI chưa được cấu hình đúng hoặc thiếu quyền. Vui lòng kiểm tra Settings > Secrets.'
    );
  }
  if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
    return new Error('Hệ thống AI đang quá tải lượt gọi. Vui lòng đợi một lát rồi thử lại.');
  }
  if (msg.includes('phản hồi quá lâu')) {
    return new Error(msg);
  }
  return new Error(`Không thể kết nối AI lúc này: ${msg}`);
}

export interface ChatAiResult {
  replyText: string;
  detectedSelfTry: boolean;
  isCheckCorrect: boolean;
  quickCheckQuestion?: string;
}

export async function generateSocraticChatReply(params: {
  subject: Subject;
  actionType: 'question' | 'attempt' | 'hint' | 'continue' | 'quick_check' | 'solution';
  userText: string;
  imageDataUrl?: string;
  history: ChatMessage[];
  quickCheckPrompt?: string;
  allowFullSolution: boolean;
}): Promise<ChatAiResult> {
  const ai = getAiClient();

  const systemInstruction = `Bạn là trợ lý học tập ThinkBridge bằng tiếng Việt, luôn đồng hành cùng học sinh phổ thông.
Nguyên tắc cốt lõi:
1. KHÔNG BAO GIỜ đưa đáp án cuối cùng hay lời giải trọn vẹn ngay từ đầu, trừ khi hệ thống báo "ALLOW_FULL_SOLUTION=true".
2. Luôn hướng dẫn từng bước ngắn gọn, rõ ràng, thân thiện, phù hợp đọc trên màn hình điện thoại (gạch đầu dòng ngắn, dễ nhìn).
3. Khuyến khích học sinh tự thử, hỏi ngược lại 1 câu gợi mở cụ thể để em tự nghĩ bước tiếp theo.
4. Nếu học sinh gửi bài làm thử hoặc câu trả lời, hãy khen điểm đúng trước, chỉ ra nhẹ nhàng chỗ cần chỉnh nếu có.
5. Nếu "ALLOW_FULL_SOLUTION=true", trình bày lời giải từng bước mạch lạc, giải thích vì sao làm vậy và chốt 1 mẹo ghi nhớ.
6. Nếu học sinh hỏi đáp án sớm khi chưa được phép (ALLOW_FULL_SOLUTION=false), hãy từ chối khéo léo và đưa 1 câu hỏi kiểm tra ngắn để em thử suy nghĩ trước.

Trả về JSON đúng schema được cung cấp.`;

  const historyText = formatHistoryContext(params.history);
  const promptText = [
    `Môn học: ${params.subject}`,
    `Loại tương tác: ${params.actionType}`,
    `ALLOW_FULL_SOLUTION=${params.allowFullSolution ? 'true' : 'false'}`,
    params.quickCheckPrompt
      ? `Câu hỏi kiểm tra ngắn đang chờ học sinh trả lời: ${params.quickCheckPrompt}`
      : '',
    `Lịch sử hội thoại gần nhất:\n${historyText}`,
    `Nội dung mới từ học sinh: ${params.userText || '(Học sinh bấm nút hỗ trợ)'}`,
  ]
    .filter(Boolean)
    .join('\n\n');

  const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
  if (params.imageDataUrl) {
    const parsedImg = parseDataUrl(params.imageDataUrl);
    if (parsedImg) {
      parts.push({ inlineData: parsedImg });
    }
  }
  parts.push({ text: promptText });

  try {
    const response = await withTimeout(
      ai.models.generateContent({
        model: MODEL_ID,
        contents: { parts },
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              replyText: {
                type: Type.STRING,
                description:
                  'Câu trả lời tiếng Việt gửi tới học sinh. Ngắn gọn, từng bước, dễ đọc trên mobile.',
              },
              detectedSelfTry: {
                type: Type.BOOLEAN,
                description:
                  'true nếu học sinh có thể hiện suy nghĩ riêng, bước giải thử, hoặc trả lời câu hỏi gợi mở; false nếu chỉ hỏi đề bài hoặc xin đáp án.',
              },
              isCheckCorrect: {
                type: Type.BOOLEAN,
                description:
                  'true nếu đây là câu trả lời cho quick_check và học sinh trả lời đúng hoặc hợp lý.',
              },
              quickCheckQuestion: {
                type: Type.STRING,
                description:
                  'Một câu hỏi kiểm tra ngắn 1-2 dòng để gợi ý học sinh tự thử ở bước tiếp theo (để trống nếu đã mở lời giải đầy đủ).',
              },
            },
            required: ['replyText', 'detectedSelfTry', 'isCheckCorrect'],
          },
        },
      }),
      30000
    );

    const raw = (response.text ?? '{}').trim();
    const parsed = JSON.parse(raw) as Partial<ChatAiResult>;
    return {
      replyText:
        parsed.replyText?.trim() ||
        'Mình đã nhận được câu hỏi của bạn. Hãy thử nêu hướng làm đầu tiên bạn nghĩ tới nhé!',
      detectedSelfTry: Boolean(parsed.detectedSelfTry),
      isCheckCorrect: Boolean(parsed.isCheckCorrect),
      quickCheckQuestion: parsed.quickCheckQuestion?.trim() || undefined,
    };
  } catch (err) {
    throw mapAiError(err);
  }
}

export async function generateTutorFirstStep(params: {
  subject: Subject;
  problemStatement: string;
}): Promise<string> {
  const ai = getAiClient();
  try {
    const response = await withTimeout(
      ai.models.generateContent({
        model: MODEL_ID,
        contents: `Môn ${params.subject}. Đề bài của học sinh: "${params.problemStatement}". Hãy đặt Bước 1 thật ngắn gọn (2-3 câu) yêu cầu học sinh xác định dữ kiện hoặc hướng tiếp cận đầu tiên, chưa đưa đáp án.`,
        config: {
          systemInstruction:
            'Bạn là gia sư AI ThinkBridge dạy từng bước bằng tiếng Việt, ngắn gọn, dễ hiểu.',
        },
      }),
      25000
    );
    return (
      response.text?.trim() ||
      'Bước 1: Em hãy đọc kỹ đề bài và liệt kê các dữ kiện đã biết cùng điều cần tìm nhé.'
    );
  } catch (err) {
    throw mapAiError(err);
  }
}

export async function evaluateTutorStep(params: {
  subject: Subject;
  problemStatement: string;
  stepNumber: number;
  stepPrompt: string;
  studentAnswer: string;
}): Promise<{ feedback: string; isCorrect: boolean; nextPrompt?: string; completed: boolean }> {
  const ai = getAiClient();
  try {
    const response = await withTimeout(
      ai.models.generateContent({
        model: MODEL_ID,
        contents: `Môn ${params.subject}.
Đề bài: "${params.problemStatement}"
Bước ${params.stepNumber}: "${params.stepPrompt}"
Câu trả lời của học sinh: "${params.studentAnswer}"
Hãy nhận xét ngắn gọn câu trả lời, đánh giá đúng/hợp lý hay chưa, và nếu chưa xong bài (tối đa 3-4 bước) hãy đặt câu hỏi bước tiếp theo. Nếu bước ${params.stepNumber} đã hoàn tất bài toán, đặt completed=true.`,
        config: {
          systemInstruction: 'Bạn là gia sư AI ThinkBridge hướng dẫn từng bước bằng tiếng Việt.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              feedback: { type: Type.STRING },
              isCorrect: { type: Type.BOOLEAN },
              nextPrompt: { type: Type.STRING },
              completed: { type: Type.BOOLEAN },
            },
            required: ['feedback', 'isCorrect', 'completed'],
          },
        },
      }),
      25000
    );

    const parsed = JSON.parse((response.text ?? '{}').trim()) as {
      feedback?: string;
      isCorrect?: boolean;
      nextPrompt?: string;
      completed?: boolean;
    };
    const completed = Boolean(parsed.completed) || params.stepNumber >= 3;
    return {
      feedback: parsed.feedback?.trim() || 'Cảm ơn phần thử làm của em!',
      isCorrect: Boolean(parsed.isCorrect),
      nextPrompt: completed
        ? undefined
        : parsed.nextPrompt?.trim() ||
          `Bước ${params.stepNumber + 1}: Từ kết quả vừa rồi, em thử tính bước tiếp theo nhé.`,
      completed,
    };
  } catch (err) {
    throw mapAiError(err);
  }
}
