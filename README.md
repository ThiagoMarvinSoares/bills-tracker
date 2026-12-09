# Finanças da Casa

App de orçamento da casa (Next.js 16 + Supabase + Tailwind). Pensado para celular, funciona no computador.

## Telas
- **Resumo**: caixa "Lançar gasto" (valor, categoria, pago com débito/PIX ou cartão, à vista ou parcelado), receitas, despesas, sobra, contas a pagar, categorias (total e % de cada uma), faturas dos cartões, tipo de gasto.
- **Cartões**: cadastrar e remover cartões (com dia de fechamento e vencimento), fatura de cada cartão no mês, próximas faturas, "Pagar fatura".
- **Lançamentos**: lista do mês (despesas/receitas), marcar como pago, editar, criar o mês seguinte a partir do anterior.
- **Parcelas**: compras parceladas, quando terminam, quanto falta, quanto sai por mês.
- **Metas**: objetivos, quanto guardar por mês e se cabe no orçamento.
- **Ano**: os 12 meses, com sobra acumulada.

## Configurar (uma vez)

### 1. Supabase
1. Crie um projeto em supabase.com.
2. **SQL Editor** → cole e rode `supabase/schema.sql` (cria as tabelas e a segurança).
3. **SQL Editor** → cole e rode `supabase/seed.sql` (importa 2027 da planilha). Rode só uma vez. Esse arquivo tem os dados de vocês e fica fora do git.
4. **Authentication → Sign In / Providers → Email**: desligue *Allow new users to sign up*.
5. **Authentication → Users → Add user → Create new user**: o e-mail e a senha que vocês dois vão usar (marque *Auto Confirm User*).
6. **SQL Editor** → libere essa conta (sem isso o app abre, mas não mostra nada):
   ```sql
   insert into membros select id from auth.users where email = 'SEU-EMAIL';
   ```
7. **Project Settings → API**: copie a *Project URL* e a *anon / publishable key*.

### 2. Rodar no computador (opcional)
```bash
cp .env.example .env.local   # e preencha as duas variáveis
npm install
npm run dev                  # http://localhost:3000
```

### 3. Vercel
1. Suba o projeto para um repositório **privado** no GitHub.
2. Na Vercel: *Add New → Project* → importe o repositório.
3. Em *Environment Variables*, adicione `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
4. *Deploy*.

### 4. No celular
Abra o endereço da Vercel → menu do navegador → **Adicionar à tela de início**. Abre como app.

## Regras
- Cada lançamento tem **um valor** e um **Pago? sim/não**. Não existe previsto x real.
- **Gasto no débito/PIX** (caixa do Resumo): despesa *Pontual*, já paga.
- **Gasto no cartão**: entra na fatura do mês certo (pelo dia de fechamento e vencimento do cartão), em aberto até "Pagar fatura". A fatura é a soma das compras; não existe linha de fatura digitada à mão.
- **Parcelado**: valor total dividido em X vezes (centavos ajustados na última), uma conta por mês, no cartão ou não.
- **Conta que repete** (Fixo, Variável, receita "Todo mês"): ao lançar, já é criada nos próximos meses ("Repetir até", padrão 12 meses). Mês que já tem a conta com o mesmo nome é pulado.
- **Criar mês**: copia as contas Fixas e Variáveis e as receitas marcadas "Todo mês". Pontuais (compras do dia a dia, no cartão ou não), receitas "Só este mês" e parcelas não são copiadas; as parcelas já são criadas todas de uma vez.
- **Excluir**: se a conta também existe nos meses seguintes (conta que repete, ou as próximas parcelas), dá para excluir só no mês ou daquele mês em diante.
- **Estimativas de cartão** importadas da planilha: apague a do mês quando começar a lançar as compras do cartão naquele mês, senão conta duas vezes.
- **Categorias** ficam em `src/lib/constants.ts`.
