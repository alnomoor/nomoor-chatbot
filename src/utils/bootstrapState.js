import { DEFAULT_PRODUCTS, DEFAULT_TRAINING } from '../data/products';
import { normalizeCatalogProducts } from './apiHelper';

export const DEFAULT_CONFIG = {
  botName: 'النمور',
  welcomeMsg:
    'أهلاً بك في متجرنا.\n' +
    'محادثة واحدة من نفس الحقل: منتج، سعر، مقارنة، توصيل، دفع، ضمان — أربط تلقائياً بما سبق في الحوار وببطاقة المنتج إن ظهرت.\n' +
    'اكتب بالاسم أو الفئة (آيباد، سماعات، ساعة ذكية، بليستيشن…). الردود مختصرة ومرتبة قدر الإمكان.',
  apiKey: '',
  /** نموذج OpenAI — الافتراضي أحدث جودة (gpt-5.5). فارغ في الواجهة يعيد الافتراضي البرمجي. */
  openAiModel: 'gpt-5.5',
  /** يُضبط من الخادم في /api/public/chat-bootstrap فقط — لا يُحفظ في DB */
  hasOpenAiKey: false,
  productsUrl: '',
  publicWebsiteUrl: '',
  storePhone: '',
  storeName: 'متجر النمور',
};

export function mergeServerState(s) {
  const pop = s.productPopularity;
  const productPopularity =
    pop && typeof pop === 'object' && !Array.isArray(pop) ? pop : {};
  return {
    products: s.products?.length ? normalizeCatalogProducts(s.products) : DEFAULT_PRODUCTS,
    training: s.training?.length ? s.training : DEFAULT_TRAINING,
    config: { ...DEFAULT_CONFIG, ...(s.config || {}) },
    productPopularity,
  };
}
