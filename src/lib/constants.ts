export const CATEGORIAS = [
  "Moradia",
  "Transporte",
  "Alimentação",
  "Saúde",
  "Educação",
  "Lazer",
  "Cartões",
  "Serviços",
  "Tecnologia",
  "Outros",
] as const;

export const TIPOS = ["Fixo", "Parcelado", "Variável", "Pontual"] as const;


export const TIPO_CORES: Record<string, string> = {
  Fixo: "bg-sky-600",
  Parcelado: "bg-amber-500",
  Variável: "bg-emerald-600",
  Pontual: "bg-violet-500",
};

export const TIPO_AJUDA: Record<string, string> = {
  Fixo: "igual todo mês",
  Parcelado: "tem data para acabar",
  Variável: "muda todo mês",
  Pontual: "acontece uma vez",
};
