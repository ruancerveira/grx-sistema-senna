/**
 * Utilitário de validação e sanitização de CPF brasileiro.
 * Implementa o algoritmo oficial da Receita Federal de cálculo dos dígitos verificadores.
 */

export function cleanCpf(value: string | null | undefined): string {
  if (!value) return "";
  return value.replace(/\D/g, "");
}

export function formatCpf(value: string | null | undefined): string {
  const digits = cleanCpf(value);
  if (digits.length <= 3) return digits;
  if (digits.length <= 6) return `${digits.slice(0, 3)}.${digits.slice(3)}`;
  if (digits.length <= 9) return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6)}`;
  return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9, 11)}`;
}

export function isValidCpf(value: string | null | undefined): boolean {
  const digits = cleanCpf(value);

  // CPF precisa ter exatamente 11 dígitos
  if (digits.length !== 11) return false;

  // Rejeita sequências onde todos os números são iguais (ex: 000.000.000-00, 111.111.111-11)
  if (/^(\d)\1{10}$/.test(digits)) return false;

  // Cálculo do primeiro dígito verificador
  let sum = 0;
  for (let i = 0; i < 9; i++) {
    sum += Number(digits.charAt(i)) * (10 - i);
  }
  let firstRemainder = (sum * 10) % 11;
  if (firstRemainder === 10 || firstRemainder === 11) {
    firstRemainder = 0;
  }
  if (firstRemainder !== Number(digits.charAt(9))) {
    return false;
  }

  // Cálculo do segundo dígito verificador
  sum = 0;
  for (let i = 0; i < 10; i++) {
    sum += Number(digits.charAt(i)) * (11 - i);
  }
  let secondRemainder = (sum * 10) % 11;
  if (secondRemainder === 10 || secondRemainder === 11) {
    secondRemainder = 0;
  }
  if (secondRemainder !== Number(digits.charAt(10))) {
    return false;
  }

  return true;
}
