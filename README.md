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
- **Conta que repete** (Fixo, Variável, receita "Todo mês"):
  - **Sem data para acabar** (padrão): entra no mês lançado e em todos os meses já criados depois dele. Ao abrir o app, os meses até 12 à frente são criados sozinhos, copiando as contas que repetem do mês anterior.
  - **Até um mês**: uma linha por mês até o fim, ligadas entre si (como parcelas); nunca é copiada além do fim.
  - Mês que já tem a conta com o mesmo nome é pulado.
  - **Editar** uma conta que repete (ou uma parcela) pergunta se a mudança vale só para o mês ou dele em diante; o "pago" de cada mês não muda. Na edição dá para trocar entre "sem data para acabar" e "até um mês".
- **Criar mês** (botão em Lançamentos, para meses que não foram criados sozinhos): copia as contas Fixas e Variáveis sem fim e as receitas "Todo mês". Pontuais, receitas "Só este mês", parcelas e contas "até um mês" não são copiadas.
- **Excluir**: se a conta também existe nos meses seguintes (conta que repete, ou as próximas parcelas), dá para excluir só no mês ou daquele mês em diante.
- **Estimativas de cartão** importadas da planilha: apague a do mês quando começar a lançar as compras do cartão naquele mês, senão conta duas vezes.
- **Categorias** ficam em `src/lib/constants.ts`.
