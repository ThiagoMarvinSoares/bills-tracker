export type Kind = "despesa" | "receita";

export type Lancamento = {
  id: string;
  kind: Kind;
  mes: string;
  data: string | null;
  descricao: string;
  categoria: string | null;
  tipo: string | null;
  valor: number;
  pago: boolean;
  observacao: string | null;
  grupo: string | null;
  cartao_id: string | null;
  parcela_atual: number | null;
  parcela_total: number | null;
  created_at?: string;
};

export type NovoLancamento = Omit<Lancamento, "id" | "created_at">;

export type Cartao = {
  id: string;
  nome: string;
  dia_fechamento: number | null;
  dia_vencimento: number | null;
  ativo: boolean;
};

export type Meta = {
  id: string;
  nome: string;
  alvo: number;
  guardado: number;
  prazo: string | null;
  observacao: string | null;
};
