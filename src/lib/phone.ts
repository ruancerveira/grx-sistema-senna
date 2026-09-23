/** Normalização de telefone BR para matching (PII — não logar o valor cru). */

export function digitsOnly(phone: string): string {
  return phone.replace(/\D/g, "");
}

/**
 * Dígitos nacionais (DDD + número). Remove o 55 do país quando presente.
 */
export function normalizePhone(phone: string): string {
  const digits = digitsOnly(phone);
  if (digits.startsWith("55") && digits.length >= 12) {
    return digits.slice(2);
  }
  return digits;
}

export function isValidBrWhatsApp(phone: string): boolean {
  const national = normalizePhone(phone);
  return national.length === 10 || national.length === 11;
}

export function formatPhoneBR(value: string): string {
  const digits = digitsOnly(value).slice(0, 11);
  if (digits.length <= 2) return digits;
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

