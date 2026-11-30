// Ficha cadastral do membro (campos equivalentes aos do SGC).
// Esta lista alimenta o formulário, a importação/exportação de planilhas e o registro de alterações.

export type Section = 'cadastro' | 'saude' | 'endereco' | 'clube';

export const SECTIONS: { id: Section; label: string }[] = [
  { id: 'cadastro', label: 'Dados cadastrais' },
  { id: 'saude', label: 'Saúde e vacinação' },
  { id: 'endereco', label: 'Endereço e família' },
  { id: 'clube', label: 'Igreja e clube' },
];

export const ROLES = [
  'Desbravador',
  'Conselheiro(a)',
  'Conselheiro(a) associado(a)',
  'Instrutor(a)',
  'Secretário(a)',
  'Tesoureiro(a)',
  'Capelão / Capelã',
  'Diretor(a) associado(a)',
  'Diretor(a)',
  'Apoio',
];

const LEGACY_ROLES: Record<string, string> = {
  desbravador: 'Desbravador',
  conselheiro: 'Conselheiro(a)',
  diretoria: 'Diretor(a) associado(a)',
  outro: 'Apoio',
};
export const roleLabel = (r?: string) => (r ? LEGACY_ROLES[r] ?? r : '—');

/** Todas as funções do membro: a principal primeiro e depois as demais. */
export const allRoles = (m: { role?: string; extraRoles?: string[] }) => [
  roleLabel(m.role),
  ...(m.extraRoles ?? []).filter((r) => r && r !== roleLabel(m.role)),
];

export const CLASSES = [
  'Amigo',
  'Companheiro',
  'Pesquisador',
  'Pioneiro',
  'Excursionista',
  'Guia',
  'Líder',
  'Líder Master',
  'Líder Master Avançado',
];

/** Vacinas do Calendário Nacional de Vacinação (crianças e adolescentes) e campanhas. */
export const VACCINES = [
  'BCG (tuberculose)',
  'Hepatite B',
  'Pentavalente / DTP (difteria, tétano e coqueluche)',
  'Poliomielite (VIP/VOP)',
  'Rotavírus',
  'Pneumocócica',
  'Meningocócica C / ACWY',
  'Febre amarela',
  'Tríplice viral (sarampo, caxumba e rubéola)',
  'Hepatite A',
  'Varicela (catapora)',
  'HPV',
  'dT / dTpa (difteria e tétano – reforço)',
  'Influenza (gripe) – última campanha',
  'COVID-19',
];

export const PROFILE_KEYS = [
  'age', 'birthDate', 'gender', 'maritalStatus', 'cpf', 'rg', 'birthCertificate', 'shirtSize', 'phone', 'landline',
  'guardian', 'guardianPhone', 'guardianRelation', 'guardianCpf', 'guardianEmail',
  'email', 'street', 'number', 'district', 'city', 'state', 'zip',
  'fatherName', 'fatherPhone', 'fatherEmail', 'motherName', 'motherPhone', 'motherEmail',
  // ficha médica (igual ao SGC)
  'bloodType', 'hasHealthPlan', 'healthPlan', 'susCard', 'emergencyContact',
  'hadCovid', 'hadChickenpox', 'hadH1n1', 'hadMeningitis', 'hadCholera', 'hadHepatitis', 'hadRubella', 'hadDengue',
  'hadMeasles', 'hadPneumonia', 'hadTetanus', 'hadMalaria', 'hadSmallpox', 'hadYellowFever', 'hadWhoopingCough',
  'hadMumps', 'hadDiphtheria',
  'allergySkin', 'allergyFood', 'allergyMedicine', 'allergies', 'allergyMeds',
  'heartProblem', 'heartMeds', 'diabetes', 'diabetesMeds', 'kidneyProblem', 'kidneyMeds', 'psychProblem', 'psychMeds',
  'bloodTransfusion', 'rhinitis', 'bronchitis', 'healthConditions', 'medications',
  'recentProblems', 'recentMeds', 'recentInjury', 'recentFracture', 'immobilizedTime', 'surgeries', 'hospitalization',
  'defSpeech', 'defHearing', 'defVisual', 'defPhysical', 'defIntellectual', 'defPsychic', 'defAutism',
  'vaccines', 'vaccinesOther', 'vaccineCardUpToDate', 'medicalNotes', 'photo',
  // igreja e clube
  'church', 'churchDistrict', 'region', 'conference', 'baptized', 'baptismDate',
  'joinDate', 'currentClass', 'completedClasses', 'specialties', 'investitures', 'insurance', 'sgcId', 'sgcRegisteredAt', 'notes',
] as const;

export type ProfileKey = (typeof PROFILE_KEYS)[number];

export type HealthGroup = 'geral' | 'doencas' | 'alergias' | 'condicoes' | 'recente' | 'deficiencias' | 'vacinacao' | 'obs';

export const HEALTH_GROUPS: { id: HealthGroup; title: string; hint?: string }[] = [
  { id: 'geral', title: 'Informações gerais' },
  { id: 'doencas', title: 'Doenças que já teve', hint: 'Toque em Sim ou Não. Toque de novo para deixar em branco.' },
  { id: 'alergias', title: 'Alergias' },
  { id: 'condicoes', title: 'Condições e tratamentos' },
  { id: 'recente', title: 'Histórico recente' },
  { id: 'deficiencias', title: 'Deficiências' },
  { id: 'vacinacao', title: 'Vacinação' },
  { id: 'obs', title: 'Observações médicas' },
];

export interface FieldDef {
  key: ProfileKey;
  label: string;
  section: Section;
  type?: 'text' | 'date' | 'select' | 'textarea' | 'tel' | 'email' | 'number' | 'yesno';
  group?: HealthGroup; // subdivisão da ficha médica
  sgc?: string; // título do campo no PDF do SGC (para importar automaticamente)
  dependsOn?: ProfileKey; // só aparece quando esse campo estiver como "Sim" (ou já tiver valor)
  options?: string[];
  full?: boolean;
  placeholder?: string;
  required?: boolean;
  aliases?: string[]; // nomes alternativos de coluna para importar planilhas
}

/**
 * Campos comuns do formulário (texto, data, lista).
 * Nome, unidade, função, foto e vacinas têm componentes próprios.
 */
export const FIELDS: FieldDef[] = [
  // Dados cadastrais
  { key: 'age', label: 'Idade', section: 'cadastro', type: 'number', required: true, placeholder: 'Ex.: 12', aliases: ['idade'] },
  { key: 'birthDate', label: 'Data de nascimento', section: 'cadastro', type: 'date', aliases: ['nascimento', 'data nascimento', 'dt nascimento'] },
  { key: 'gender', label: 'Sexo', section: 'cadastro', type: 'select', options: ['Masculino', 'Feminino'] },
  { key: 'maritalStatus', label: 'Estado civil', section: 'cadastro', type: 'select', options: ['Solteiro(a)', 'Casado(a)', 'Divorciado(a)', 'Viúvo(a)', 'União estável'], aliases: ['estado civil'] },
  { key: 'shirtSize', label: 'Tamanho do uniforme', section: 'cadastro', type: 'select', options: ['PP', 'P', 'M', 'G', 'GG', 'XG', '8', '10', '12', '14', '16'], aliases: ['tamanho', 'camiseta'] },
  { key: 'cpf', label: 'CPF', section: 'cadastro', placeholder: '000.000.000-00' },
  { key: 'rg', label: 'RG', section: 'cadastro', placeholder: '00.000.000-0', aliases: ['rg', 'identidade', 'documento'] },
  { key: 'birthCertificate', label: 'Certidão de nascimento (matrícula)', section: 'cadastro', full: true, placeholder: '000000 00 00 0000 0 00000 000 0000000 00', aliases: ['certidao', 'certidao de nascimento'] },
  { key: 'phone', label: 'Celular', section: 'cadastro', type: 'tel', placeholder: '(00) 00000-0000', aliases: ['celular', 'whatsapp', 'telefone', 'fone', 'contato'] },
  { key: 'landline', label: 'Telefone fixo', section: 'cadastro', type: 'tel', placeholder: '(00) 0000-0000', aliases: ['telefone fixo'] },
  { key: 'guardian', label: 'Responsável legal', section: 'cadastro', aliases: ['responsavel', 'nome do responsavel'] },
  { key: 'guardianPhone', label: 'Telefone do responsável', section: 'cadastro', type: 'tel', placeholder: '(00) 00000-0000', aliases: ['telefone responsavel'] },
  { key: 'guardianCpf', label: 'CPF do responsável', section: 'cadastro', placeholder: '000.000.000-00', aliases: ['cpf do responsavel'] },
  { key: 'guardianEmail', label: 'E-mail do responsável', section: 'cadastro', type: 'email', aliases: ['email do responsavel'] },
  { key: 'guardianRelation', label: 'Parentesco', section: 'cadastro', type: 'select', options: ['Mãe', 'Pai', 'Avó / Avô', 'Tia / Tio', 'Irmã / Irmão', 'Outro'], aliases: ['parentesco'] },

  // Saúde e vacinação — ficha médica completa (mesmos itens do SGC)
  { key: 'bloodType', label: 'Tipo sanguíneo', section: 'saude', group: 'geral', sgc: 'Tipo sanguíneo', type: 'select', options: ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'Não sabe'], aliases: ['tipo sanguineo', 'sangue', 'fator rh'] },
  { key: 'emergencyContact', label: 'Contato de emergência', section: 'saude', group: 'geral', placeholder: 'Nome e telefone', aliases: ['emergencia'] },
  { key: 'susCard', label: 'Cartão do SUS', section: 'saude', group: 'geral', sgc: 'Carteira SUS', aliases: ['sus', 'cartao sus'] },
  { key: 'hasHealthPlan', label: 'Possui plano de saúde', section: 'saude', group: 'geral', sgc: 'Plano', type: 'yesno', aliases: ['plano'] },
  { key: 'healthPlan', label: 'Nome do plano', section: 'saude', group: 'geral', sgc: 'Nome do plano', dependsOn: 'hasHealthPlan', aliases: ['convenio', 'nome do plano'] },

  { key: 'hadCovid', label: 'COVID-19', section: 'saude', group: 'doencas', sgc: 'COVID-19', type: 'yesno' },
  { key: 'hadChickenpox', label: 'Catapora', section: 'saude', group: 'doencas', sgc: 'Catapora', type: 'yesno' },
  { key: 'hadH1n1', label: 'H1N1', section: 'saude', group: 'doencas', sgc: 'H1N1', type: 'yesno' },
  { key: 'hadMeningitis', label: 'Meningite', section: 'saude', group: 'doencas', sgc: 'Meningite', type: 'yesno' },
  { key: 'hadCholera', label: 'Cólera', section: 'saude', group: 'doencas', sgc: 'Cólera', type: 'yesno' },
  { key: 'hadHepatitis', label: 'Hepatite', section: 'saude', group: 'doencas', sgc: 'Hepatite', type: 'yesno' },
  { key: 'hadRubella', label: 'Rubéola', section: 'saude', group: 'doencas', sgc: 'Rubéola', type: 'yesno' },
  { key: 'hadDengue', label: 'Dengue', section: 'saude', group: 'doencas', sgc: 'Dengue', type: 'yesno' },
  { key: 'hadMeasles', label: 'Sarampo', section: 'saude', group: 'doencas', sgc: 'Sarampo', type: 'yesno' },
  { key: 'hadPneumonia', label: 'Pneumonia', section: 'saude', group: 'doencas', sgc: 'Pneumonia', type: 'yesno' },
  { key: 'hadTetanus', label: 'Tétano', section: 'saude', group: 'doencas', sgc: 'Tétano', type: 'yesno' },
  { key: 'hadMalaria', label: 'Malária', section: 'saude', group: 'doencas', sgc: 'Malária', type: 'yesno' },
  { key: 'hadSmallpox', label: 'Varíola', section: 'saude', group: 'doencas', sgc: 'Varíola', type: 'yesno' },
  { key: 'hadYellowFever', label: 'Febre amarela', section: 'saude', group: 'doencas', sgc: 'Febre amarela', type: 'yesno' },
  { key: 'hadWhoopingCough', label: 'Coqueluche', section: 'saude', group: 'doencas', sgc: 'Coqueluche', type: 'yesno' },
  { key: 'hadMumps', label: 'Caxumba', section: 'saude', group: 'doencas', sgc: 'Caxumba', type: 'yesno' },
  { key: 'hadDiphtheria', label: 'Difteria', section: 'saude', group: 'doencas', sgc: 'Difteria', type: 'yesno' },

  { key: 'allergySkin', label: 'Alergia na pele', section: 'saude', group: 'alergias', sgc: 'Alergia na pele', type: 'yesno' },
  { key: 'allergyFood', label: 'Alergia alimentar', section: 'saude', group: 'alergias', sgc: 'Alergia alimentar', type: 'yesno' },
  { key: 'allergyMedicine', label: 'Alergia a medicamento', section: 'saude', group: 'alergias', sgc: 'Alergia a algum medicamento', type: 'yesno' },
  { key: 'allergies', label: 'Quais alergias', section: 'saude', group: 'alergias', sgc: 'Alergias', type: 'textarea', full: true, placeholder: 'Ex.: amendoim, dipirona, picada de abelha…', aliases: ['alergia', 'alergias'] },
  { key: 'allergyMeds', label: 'Remédios para alergia', section: 'saude', group: 'alergias', sgc: 'Remédios/alergias', full: true, placeholder: 'Nome, dose e quando usar' },

  { key: 'heartProblem', label: 'Problemas cardíacos', section: 'saude', group: 'condicoes', sgc: 'Problemas cardíacos', type: 'yesno' },
  { key: 'heartMeds', label: 'Remédios para o coração', section: 'saude', group: 'condicoes', sgc: 'Remédios para cardíacos', dependsOn: 'heartProblem', full: true },
  { key: 'diabetes', label: 'Diabetes', section: 'saude', group: 'condicoes', sgc: 'Diabético', type: 'yesno' },
  { key: 'diabetesMeds', label: 'Remédios para diabetes', section: 'saude', group: 'condicoes', sgc: 'Remédios para diabetes', dependsOn: 'diabetes', full: true },
  { key: 'kidneyProblem', label: 'Problemas renais', section: 'saude', group: 'condicoes', sgc: 'Problemas renais', type: 'yesno' },
  { key: 'kidneyMeds', label: 'Remédios para os rins', section: 'saude', group: 'condicoes', sgc: 'Remédios para renais', dependsOn: 'kidneyProblem', full: true },
  { key: 'psychProblem', label: 'Problemas psicológicos', section: 'saude', group: 'condicoes', sgc: 'Problemas psicológicos', type: 'yesno' },
  { key: 'psychMeds', label: 'Remédios psicológicos', section: 'saude', group: 'condicoes', sgc: 'Remédios/psicológicos', dependsOn: 'psychProblem', full: true },
  { key: 'rhinitis', label: 'Rinite', section: 'saude', group: 'condicoes', sgc: 'Renite', type: 'yesno' },
  { key: 'bronchitis', label: 'Bronquite', section: 'saude', group: 'condicoes', sgc: 'Bronquite', type: 'yesno' },
  { key: 'bloodTransfusion', label: 'Já recebeu transfusão de sangue', section: 'saude', group: 'condicoes', sgc: 'Transfusão de sangue', type: 'yesno' },
  { key: 'healthConditions', label: 'Outros problemas de saúde', section: 'saude', group: 'condicoes', sgc: 'Outros problemas', type: 'textarea', full: true, placeholder: 'Doenças crônicas, restrições físicas, cuidados especiais…', aliases: ['problemas de saude', 'doencas', 'condicoes', 'restricoes', 'outros problemas'] },
  { key: 'medications', label: 'Outros medicamentos de uso contínuo', section: 'saude', group: 'condicoes', sgc: 'Outros medicamentos', type: 'textarea', full: true, placeholder: 'Nome, dose e horário', aliases: ['medicamentos', 'remedios', 'outros medicamentos'] },

  { key: 'recentProblems', label: 'Problemas de saúde recentes', section: 'saude', group: 'recente', sgc: 'Problemas recente' },
  { key: 'recentMeds', label: 'Medicamentos recentes', section: 'saude', group: 'recente', sgc: 'Medicamentos recentes' },
  { key: 'recentInjury', label: 'Ferimento grave recente', section: 'saude', group: 'recente', sgc: 'Ferimento grave recente' },
  { key: 'recentFracture', label: 'Tipo de fratura recente', section: 'saude', group: 'recente', sgc: 'Tipo de fratura recente' },
  { key: 'immobilizedTime', label: 'Tempo imobilizado', section: 'saude', group: 'recente', sgc: 'Tempo imobilizado' },
  { key: 'surgeries', label: 'Cirurgias realizadas', section: 'saude', group: 'recente', sgc: 'Passou por cirurgias' },
  { key: 'hospitalization', label: 'Motivo de internação', section: 'saude', group: 'recente', sgc: 'Motivo de internação', full: true },

  { key: 'defSpeech', label: 'Fala', section: 'saude', group: 'deficiencias', sgc: 'Fala', type: 'yesno' },
  { key: 'defHearing', label: 'Auditiva', section: 'saude', group: 'deficiencias', sgc: 'Auditiva', type: 'yesno' },
  { key: 'defVisual', label: 'Visual', section: 'saude', group: 'deficiencias', sgc: 'visual', type: 'yesno' },
  { key: 'defPhysical', label: 'Física', section: 'saude', group: 'deficiencias', sgc: 'Física', type: 'yesno' },
  { key: 'defIntellectual', label: 'Intelectual', section: 'saude', group: 'deficiencias', sgc: 'Intelectual', type: 'yesno' },
  { key: 'defPsychic', label: 'Psíquica', section: 'saude', group: 'deficiencias', sgc: 'Psíquica', type: 'yesno' },
  { key: 'defAutism', label: 'Autismo (TEA)', section: 'saude', group: 'deficiencias', sgc: 'Autismo', type: 'yesno' },

  { key: 'vaccineCardUpToDate', label: 'Caderneta de vacinação', section: 'saude', group: 'vacinacao', type: 'select', options: ['Em dia', 'Atrasada', 'Não apresentada'], aliases: ['caderneta', 'carteira de vacinacao'] },
  { key: 'vaccinesOther', label: 'Outras vacinas / observações', section: 'saude', group: 'vacinacao', type: 'textarea', full: true, aliases: ['outras vacinas'] },

  { key: 'medicalNotes', label: 'Observações médicas', section: 'saude', group: 'obs', sgc: 'Observações', type: 'textarea', full: true, placeholder: 'Orientações para a equipe de saúde no acampamento…', aliases: ['observacoes medicas'] },

  // Endereço e família
  { key: 'email', label: 'E-mail', section: 'endereco', type: 'email' },
  { key: 'zip', label: 'CEP', section: 'endereco', placeholder: '00000-000' },
  { key: 'street', label: 'Logradouro', section: 'endereco', full: true, aliases: ['endereco', 'rua'] },
  { key: 'number', label: 'Número', section: 'endereco', aliases: ['numero', 'nº'] },
  { key: 'district', label: 'Bairro', section: 'endereco' },
  { key: 'city', label: 'Cidade', section: 'endereco', aliases: ['municipio'] },
  { key: 'state', label: 'UF', section: 'endereco', aliases: ['estado'] },
  { key: 'motherName', label: 'Nome da mãe', section: 'endereco', aliases: ['mae'] },
  { key: 'motherPhone', label: 'Telefone da mãe', section: 'endereco', type: 'tel' },
  { key: 'motherEmail', label: 'E-mail da mãe', section: 'endereco', type: 'email' },
  { key: 'fatherName', label: 'Nome do pai', section: 'endereco', aliases: ['pai'] },
  { key: 'fatherPhone', label: 'Telefone do pai', section: 'endereco', type: 'tel' },
  { key: 'fatherEmail', label: 'E-mail do pai', section: 'endereco', type: 'email' },

  // Igreja e clube
  { key: 'church', label: 'Igreja', section: 'clube', aliases: ['igreja local'] },
  { key: 'churchDistrict', label: 'Distrito', section: 'clube', aliases: ['distrito'] },
  { key: 'conference', label: 'Campo (Associação)', section: 'clube', aliases: ['campo', 'associacao'] },
  { key: 'region', label: 'Região', section: 'clube', aliases: ['regiao'] },
  { key: 'baptized', label: 'Batizado(a)', section: 'clube', type: 'select', options: ['Sim', 'Não'], aliases: ['batizado'] },
  { key: 'baptismDate', label: 'Data do batismo', section: 'clube', type: 'date' },
  { key: 'joinDate', label: 'Data de ingresso no clube', section: 'clube', type: 'date', aliases: ['ingresso', 'data de ingresso'] },
  { key: 'currentClass', label: 'Classe atual', section: 'clube', type: 'select', options: CLASSES, aliases: ['classe'] },
  { key: 'insurance', label: 'Seguro anual', section: 'clube', type: 'select', options: ['Pago', 'Pendente'], aliases: ['seguro'] },
  { key: 'sgcId', label: 'Código no SGC', section: 'clube', aliases: ['codigo', 'código sgc', 'id sgc', 'matricula'] },
  { key: 'sgcRegisteredAt', label: 'Cadastrado no SGC em', section: 'clube', aliases: ['cadastrado em'] },
  { key: 'completedClasses', label: 'Classes concluídas', section: 'clube', type: 'textarea', full: true, placeholder: 'Uma por linha', aliases: ['classes concluidas'] },
  { key: 'specialties', label: 'Especialidades', section: 'clube', type: 'textarea', full: true, placeholder: 'Uma por linha', aliases: ['especialidade'] },
  { key: 'investitures', label: 'Investiduras', section: 'clube', type: 'textarea', full: true, placeholder: 'Ex.: 2025 – Amigo', aliases: ['investidura'] },
  { key: 'notes', label: 'Observações', section: 'clube', type: 'textarea', full: true, aliases: ['obs', 'observacao'] },
];

export const fieldLabel = (key: string) =>
  ({ name: 'Nome completo', unitId: 'Unidade', role: 'Função principal', extraRoles: 'Outras funções', active: 'Situação', vaccines: 'Vacinas', photo: 'Foto' })[key] ??
  FIELDS.find((f) => f.key === key)?.label ??
  key;

/** Idade calculada pela data de nascimento; se não houver, usa a idade informada. */
export function age(m: { birthDate?: string; age?: string } | undefined | null): number | null {
  if (!m) return null;
  if (m.birthDate) {
    const b = new Date(m.birthDate + 'T12:00:00');
    if (!Number.isNaN(b.getTime())) {
      const now = new Date();
      let a = now.getFullYear() - b.getFullYear();
      if (now.getMonth() < b.getMonth() || (now.getMonth() === b.getMonth() && now.getDate() < b.getDate())) a--;
      return a;
    }
  }
  const n = parseInt(m.age ?? '', 10);
  return Number.isFinite(n) ? n : null;
}

export const vaccineList = (v?: string) => (v ? v.split('\n').map((x) => x.trim()).filter(Boolean) : []);

/** Percentual da ficha preenchida (itens essenciais). */
export function completeness(m: Partial<Record<ProfileKey, string>>) {
  const checks = [
    !!(m.age || m.birthDate),
    !!(m.cpf || m.rg),
    !!(m.phone || m.guardianPhone),
    !!m.guardian,
    !!m.bloodType,
    !!m.emergencyContact,
    vaccineList(m.vaccines).length > 0 || !!m.vaccineCardUpToDate,
    !!m.photo,
    !!m.gender,
    !!m.currentClass,
  ];
  return Math.round((checks.filter(Boolean).length / checks.length) * 100);
}

/** Alertas de saúde (o que a equipe precisa saber de imediato). */
export function healthAlerts(m: Partial<Record<ProfileKey, string>>): string[] {
  const yes = (k: ProfileKey) => m[k] === 'Sim';
  const out: string[] = [];
  if (yes('allergyFood')) out.push('Alergia alimentar');
  if (yes('allergyMedicine')) out.push('Alergia a medicamento');
  if (yes('allergySkin')) out.push('Alergia na pele');
  if (m.allergies?.trim() && !out.some((x) => x.startsWith('Alergia'))) out.push('Alergia');
  if (yes('heartProblem')) out.push('Cardíaco');
  if (yes('diabetes')) out.push('Diabetes');
  if (yes('kidneyProblem')) out.push('Problema renal');
  if (yes('psychProblem')) out.push('Acompanhamento psicológico');
  if (yes('bronchitis')) out.push('Bronquite');
  const defs = FIELDS.filter((f) => f.group === 'deficiencias' && yes(f.key)).map((f) => f.label.toLowerCase());
  if (defs.length) out.push('Deficiência: ' + defs.join(', '));
  if (m.medications?.trim() || ['heartMeds', 'diabetesMeds', 'kidneyMeds', 'psychMeds'].some((k) => m[k as ProfileKey]?.trim()))
    out.push('Usa medicamento contínuo');
  return out;
}
