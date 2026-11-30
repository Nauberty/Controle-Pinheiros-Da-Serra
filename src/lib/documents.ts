// Pontuação automática (máscara) de documentos brasileiros e validação do CPF.

/** CPF: 000.000.000-00 (formata enquanto digita) */
export function maskCpf(v: string): string {
  const d = v.replace(/\D/g, '').slice(0, 11);
  return d
    .replace(/^(\d{3})(\d)/, '$1.$2')
    .replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/\.(\d{3})(\d{1,2})$/, '.$1-$2');
}

/** Confere os dois dígitos verificadores do CPF. */
export function isValidCpf(v: string): boolean {
  const d = v.replace(/\D/g, '');
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  const digit = (len: number) => {
    let sum = 0;
    for (let i = 0; i < len; i++) sum += Number(d[i]) * (len + 1 - i);
    const r = (sum * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return digit(9) === Number(d[9]) && digit(10) === Number(d[10]);
}

/**
 * RG: 00.000.000-0 (aceita X no final).
 * Com mais de 9 dígitos, entende que é a matrícula da Certidão de nascimento (32 dígitos):
 * 000000 00 00 0000 0 00000 000 0000000 00
 */
export function maskRgOrCertidao(v: string): string {
  const raw = v.toUpperCase().replace(/[^\dX]/g, '');
  const digits = raw.replace(/X/g, '');
  if (digits.length > 9) {
    const d = digits.slice(0, 32);
    const groups = [6, 2, 2, 4, 1, 5, 3, 7, 2];
    const out: string[] = [];
    let i = 0;
    for (const g of groups) {
      if (i >= d.length) break;
      out.push(d.slice(i, i + g));
      i += g;
    }
    return out.join(' ');
  }
  // X só é permitido como último caractere (dígito verificador do RG)
  const x = raw.endsWith('X') && digits.length === 8 ? 'X' : '';
  const r = (digits + x).slice(0, 9);
  return r
    .replace(/^(\d{2})(\d)/, '$1.$2')
    .replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/^(\d{2})\.(\d{3})\.(\d{3})([\dX])$/, '$1.$2.$3-$4');
}
