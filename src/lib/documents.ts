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

/** Matrícula da certidão de nascimento (32 dígitos): 000000 00 00 0000 0 00000 000 0000000 00 */
export function maskCertidao(v: string): string {
  const d = v.replace(/\D/g, '').slice(0, 32);
  const out: string[] = [];
  let i = 0;
  for (const g of [6, 2, 2, 4, 1, 5, 3, 7, 2]) {
    if (i >= d.length) break;
    out.push(d.slice(i, i + g));
    i += g;
  }
  return out.join(' ');
}

/** Telefone: (11) 98888-7777 (celular) ou (11) 3333-4444 (fixo). Remove o +55 se vier junto. */
export function maskPhone(v: string): string {
  let d = v.replace(/\D/g, '');
  if (d.length > 11 && d.startsWith('55')) d = d.slice(2);
  d = d.slice(0, 11);
  if (!d) return '';
  if (d.length <= 2) return `(${d}`;
  const ddd = d.slice(0, 2);
  const rest = d.slice(2);
  if (rest.length <= 4) return `(${ddd}) ${rest}`;
  // 9 dígitos (celular) → 5-4 · 8 dígitos (fixo) → 4-4
  const split = rest.length === 9 ? 5 : 4;
  return `(${ddd}) ${rest.slice(0, split)}-${rest.slice(split)}`;
}

/** CEP: 00000-000 */
export function maskCep(v: string): string {
  const d = v.replace(/\D/g, '').slice(0, 8);
  return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
}

/** Aplica a pontuação certa conforme o campo da ficha. */
export function maskField(key: string, v: string): string {
  if (!v) return v;
  if (key === 'cpf' || key === 'guardianCpf') return maskCpf(v);
  if (key === 'birthCertificate') return maskCertidao(v);
  if (key === 'landline') return maskPhone(v);
  if (key === 'rg') return maskRgOrCertidao(v);
  if (key === 'zip') return maskCep(v);
  if (key === 'phone' || key === 'guardianPhone' || key === 'fatherPhone' || key === 'motherPhone') return maskPhone(v);
  return v;
}
