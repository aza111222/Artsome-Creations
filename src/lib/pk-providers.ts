/** Banks and wallets in Pakistan, for the Owner's "Add method" search. "Other" lets them type any name. */
export const PK_BANKS = [
  "Allied Bank", "Askari Bank", "Bank Alfalah", "Bank Al Habib", "BankIslami", "Bank of Khyber", "Bank of Punjab",
  "Dubai Islamic Bank", "Faysal Bank", "First Women Bank", "Habib Bank (HBL)", "Habib Metropolitan Bank", "JS Bank",
  "MCB Bank", "MCB Islamic Bank", "Meezan Bank", "National Bank of Pakistan", "Samba Bank", "Silkbank", "Sindh Bank",
  "Soneri Bank", "Standard Chartered", "Summit Bank", "United Bank (UBL)", "Al Baraka Bank", "Citibank", "Bank of China",
  "Industrial and Commercial Bank of China", "Deutsche Bank", "Zarai Taraqiati Bank", "SME Bank", "Punjab Provincial Cooperative Bank",
  "HBL Microfinance Bank", "Khushhali Microfinance Bank", "Mobilink Microfinance Bank", "NRSP Microfinance Bank", "Telenor Microfinance Bank",
  "U Microfinance Bank", "FINCA Microfinance Bank", "Advans Pakistan Microfinance Bank", "Pak Oman Microfinance Bank", "Sindh Microfinance Bank",
  "Apna Microfinance Bank", "LOLC Microfinance Bank", "Mashreq Bank Pakistan", "Raqami Islamic Digital Bank", "Easypaisa Digital Bank",
] as const;

export const PK_WALLETS = ["JazzCash", "Easypaisa", "SadaPay", "NayaPay", "UBL Digital", "HBL Konnect", "Upaisa", "Zindigi", "Keenu"] as const;

/** Case-insensitive search; best matches (start of a word) first. */
export function searchProviders(list: readonly string[], query: string, max = 8): string[] {
  const q = query.trim().toLowerCase();
  if (!q) return list.slice(0, max);
  const starts = list.filter((x) => x.toLowerCase().split(/[\s()]+/).some((w) => w.startsWith(q)));
  const inside = list.filter((x) => !starts.includes(x) && x.toLowerCase().includes(q));
  return [...starts, ...inside].slice(0, max);
}
