// ============================================
//  utils/customerSession.js
//  معرّف جلسة دائم للعميل (للمحادثة + السلة + الطلبات)
// ============================================

const SID_KEY = 'nomoor_customer_sid_v1';

const generateSid = () => {
  const t = Date.now().toString(36);
  const r = Math.random().toString(36).slice(2, 10);
  return `c_${t}_${r}`;
};

export const getCustomerSid = () => {
  try {
    let sid = localStorage.getItem(SID_KEY);
    if (!sid || !/^[a-zA-Z0-9_-]{6,64}$/.test(sid)) {
      sid = generateSid();
      localStorage.setItem(SID_KEY, sid);
    }
    return sid;
  } catch {
    return generateSid();
  }
};

export const resetCustomerSid = () => {
  try {
    localStorage.removeItem(SID_KEY);
  } catch {
    /* */
  }
  return getCustomerSid();
};
