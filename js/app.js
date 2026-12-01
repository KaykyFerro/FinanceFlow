(() => {
  "use strict";

  const state = {
    data: null,
    view: "dashboard",
    month: new Date(new Date().getFullYear(), new Date().getMonth(), 1),
    search: "",
    financeFilter: "all",
    toastTimer: null
  };

  const money = value => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number(value || 0));
  const quantity = value => new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 3 }).format(Number(value || 0));
  const esc = value => String(value ?? "").replace(/[&<>"']/g, character => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);
  const today = () => localDate(new Date());
  const localDate = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  const readableDate = value => value ? new Intl.DateTimeFormat("pt-BR", { dateStyle: "medium" }).format(new Date(`${String(value).slice(0, 10)}T12:00:00`)) : "—";
  const monthKey = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
  const monthLabel = date => new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric" }).format(date).replace(/^./, letter => letter.toUpperCase());
  const storeId = () => state.data?.activeStoreId || "";
  const currentStore = () => state.data?.entities.store[storeId()] || null;
  const rows = (type, includeDeleted = false) => state.data ? FinanceData.rows(state.data, type, storeId(), includeDeleted) : [];
  const visibleStores = () => state.data ? FinanceData.allRows(state.data, "store").sort((a, b) => a.name.localeCompare(b.name, "pt-BR")) : [];
  const activeAccounts = () => rows("account").sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  const cashAccounts = () => activeAccounts().filter(account => account.type !== "Investment");
  const activeCategories = () => rows("category").sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  const activeProducts = () => rows("product").sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
  const activeTransactions = () => rows("transaction").sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b._version?.at).localeCompare(String(a._version?.at)));

  function titleBlock(eyebrow, title, subtitle, actions = "") {
    return `<div class="page-heading"><div><div class="eyebrow">${esc(eyebrow)}</div><h1>${esc(title)}</h1><p>${esc(subtitle)}</p></div><div class="heading-actions">${actions}</div></div>`;
  }

  function actionButton(action, label, variant = "button-primary", icon = "") {
    return `<button class="button ${variant}" type="button" data-action="${esc(action)}">${icon ? `<span>${icon}</span>` : ""}${label}</button>`;
  }

  function emptyBlock(icon, heading, detail, action = "") {
    return `<div class="empty-state"><div class="empty-icon">${icon}</div><strong>${esc(heading)}</strong><p>${esc(detail)}</p>${action}</div>`;
  }

  function renderStoreSelector() {
    const select = document.getElementById("storeSelect");
    const stores = visibleStores();
    select.innerHTML = stores.length
      ? stores.map(store => `<option value="${esc(store.id)}">${esc(store.name)}</option>`).join("")
      : `<option value="">Nenhuma loja</option>`;
    select.value = stores.some(store => store.id === storeId()) ? storeId() : (stores[0]?.id || "");
    select.disabled = stores.length === 0;
    document.getElementById("addStoreTop").disabled = !state.data;
  }

  function setSyncStatus(status) {
    const shell = document.getElementById("syncStatus");
    shell.dataset.state = status.state || "local";
    document.getElementById("syncLabel").textContent = status.message || "Somente neste dispositivo";
  }

  function monthTransactions() {
    const key = monthKey(state.month);
    return activeTransactions().filter(tx => String(tx.date).slice(0, 7) === key);
  }

  function summary() {
    const accounts = activeAccounts();
    const transactions = monthTransactions();
    const operating = new Set(accounts.filter(account => account.type !== "Investment").map(account => account.id));
    const investmentAccounts = accounts.filter(account => account.type === "Investment");
    const income = transactions.filter(tx => tx.type === "Income" && operating.has(tx.accountId)).reduce((sum, tx) => sum + Number(tx.amount || 0), 0);
    const expense = transactions.filter(tx => tx.type === "Expense" && operating.has(tx.accountId)).reduce((sum, tx) => sum + Number(tx.amount || 0), 0);
    const cash = accounts.filter(account => account.type !== "Investment").reduce((sum, account) => sum + FinanceData.accountBalance(state.data, account), 0);
    const investments = investmentAccounts.reduce((sum, account) => sum + FinanceData.accountBalance(state.data, account), 0);
    const products = activeProducts();
    const stockValue = products.reduce((sum, product) => sum + Math.max(0, FinanceData.stockOnHand(state.data, product.id)) * Number(product.costPrice || 0), 0);
    const lowStock = products.filter(product => FinanceData.stockOnHand(state.data, product.id) <= Number(product.minStock || 0));
    return { accounts, transactions, income, expense, cash, investments, products, stockValue, lowStock };
  }

  function metric(label, value, icon, color = "", foot = "") {
    return `<article class="metric-card"><div class="metric-top"><span>${esc(label)}</span><span class="metric-icon ${color}">${icon}</span></div><div class="metric-value">${typeof value === "number" ? money(value) : esc(value)}</div><div class="metric-foot">${esc(foot)}</div></article>`;
  }

  function accountList(accounts, withActions = false) {
    if (!accounts.length) return emptyBlock("⌂", "Nenhuma conta cadastrada", "Cadastre a conta usada para movimentar o caixa.", actionButton("add-account", "Adicionar conta", "button-primary button-small", "＋"));
    return `<div class="account-list">${accounts.map(account => `<div class="account-row"><div class="account-main"><strong>${esc(account.name)}</strong><small>${esc(account.institution || accountTypeLabel(account.type))}</small></div><div class="account-balance">${money(FinanceData.accountBalance(state.data, account))}</div>${withActions ? `<div class="table-actions"><button class="text-button" data-action="edit-account" data-id="${esc(account.id)}">Editar</button><button class="text-button danger" data-action="delete-account" data-id="${esc(account.id)}">Remover</button></div>` : ""}</div>`).join("")}</div>`;
  }

  function accountTypeLabel(type) {
    return ({ Checking: "Conta corrente", Savings: "Poupança", Wallet: "Carteira", Cash: "Dinheiro", Investment: "Investimento" })[type] || type || "Conta";
  }

  function monthSwitcher() {
    return `<div class="month-controls"><button class="icon-button" type="button" data-month="-1" aria-label="Mês anterior">‹</button><strong>${esc(monthLabel(state.month))}</strong><button class="icon-button" type="button" data-month="1" aria-label="Próximo mês">›</button></div>`;
  }

  function cashflowChart(transactions) {
    const days = new Date(state.month.getFullYear(), state.month.getMonth() + 1, 0).getDate();
    const values = Array.from({ length: days }, (_, index) => ({ day: index + 1, income: 0, expense: 0 }));
    for (const tx of transactions) {
      const day = Number(String(tx.date).slice(8, 10));
      if (!values[day - 1]) continue;
      if (tx.type === "Income") values[day - 1].income += Number(tx.amount || 0);
      else values[day - 1].expense += Number(tx.amount || 0);
    }
    const max = Math.max(1, ...values.flatMap(value => [value.income, value.expense]));
    const step = days > 20 ? 3 : days > 14 ? 2 : 1;
    return `<div class="chart">${values.map(value => `<div class="chart-col" title="Dia ${value.day}: entradas ${money(value.income)} · saídas ${money(value.expense)}"><div class="chart-bars"><i class="chart-bar" style="height:${Math.max(value.income ? 3 : 0, value.income / max * 100)}%"></i><i class="chart-bar expense" style="height:${Math.max(value.expense ? 3 : 0, value.expense / max * 100)}%"></i></div><span class="chart-label">${value.day === 1 || value.day % step === 0 ? value.day : ""}</span></div>`).join("")}</div>`;
  }

  function transactionRows(transactions, limit = 8) {
    const categories = new Map(activeCategories().map(category => [category.id, category.name]));
    const accounts = new Map(activeAccounts().map(account => [account.id, account.name]));
    const list = transactions.slice(0, limit);
    if (!list.length) return `<tr><td colspan="6" class="muted">Nenhuma movimentação neste período.</td></tr>`;
    return list.map(tx => {
      const linked = Boolean(tx.originId);
      return `<tr><td>${readableDate(tx.date)}</td><td><strong>${esc(tx.description)}</strong>${linked ? `<div class="metric-foot">${tx.originType === "purchase" ? "Compra de estoque" : "Venda de produto"}</div>` : ""}</td><td>${esc(categories.get(tx.categoryId) || "Sem categoria")}</td><td>${esc(accounts.get(tx.accountId) || "Conta removida")}</td><td><span class="badge ${tx.type === "Income" ? "badge-green" : "badge-red"}">${tx.type === "Income" ? "Entrada" : "Saída"}</span></td><td class="${tx.type === "Income" ? "green-text" : "red-text"}"><strong>${money(tx.amount)}</strong></td></tr>`;
    }).join("");
  }

  function dashboardView() {
    const data = summary();
    const accounts = data.accounts.filter(account => account.type !== "Investment");
    const recent = activeTransactions().slice(0, 6);
    const low = data.lowStock.slice(0, 5);
    const actions = `${actionButton("add-transaction", "Nova movimentação", "button-quiet", "↗")}${actionButton("new-purchase", "Registrar compra", "button-primary", "＋")}`;
    return titleBlock("Visão geral", `Resumo de ${currentStore().name}`, "Acompanhe o caixa e o estoque da loja.", actions) +
      `<section class="metric-grid">${metric("Entradas no mês", data.income, "↗", "")}${metric("Saídas no mês", data.expense, "↘", "red")}${metric("Saldo disponível", data.cash, "⌂", "blue", "Contas fora de investimentos")}${metric("Valor em estoque", data.stockValue, "▦", "amber", `${data.products.length} produto(s) ativo(s)`)}</section>` +
      `<section class="dashboard-grid"><article class="panel"><div class="panel-header"><div><h2>Fluxo do caixa</h2><div class="panel-subtitle">Entradas e saídas por dia</div></div>${monthSwitcher()}</div><div class="chart-legend"><span><i class="legend-dot"></i>Entradas</span><span><i class="legend-dot expense"></i>Saídas</span></div>${cashflowChart(data.transactions)}</article><article class="panel"><div class="panel-header"><div><h2>Contas da loja</h2><div class="panel-subtitle">Saldo atual de cada conta</div></div><button class="button button-quiet button-small" type="button" data-action="add-account">＋ Conta</button></div>${accountList(accounts)}</article></section>` +
      `<div class="section-row"><h2>Estoque baixo</h2><button class="button-link" type="button" data-view="inventory">Ver estoque →</button></div><article class="panel">${low.length ? `<div class="table-wrap"><table class="data-table"><thead><tr><th>PRODUTO</th><th>EM ESTOQUE</th><th>MÍNIMO</th><th>SITUAÇÃO</th></tr></thead><tbody>${low.map(product => { const stock = FinanceData.stockOnHand(state.data, product.id); return `<tr><td><strong>${esc(product.name)}</strong></td><td>${quantity(stock)} ${esc(product.unit || "un.")}</td><td>${quantity(product.minStock)}</td><td><span class="badge ${stock <= 0 ? "badge-red" : "badge-amber"}">${stock <= 0 ? "Sem estoque" : "Repor"}</span></td></tr>`; }).join("")}</tbody></table></div>` : emptyBlock("✓", "Estoque em dia", "Nenhum produto atingiu o limite mínimo definido.")}</article>` +
      `<div class="section-row"><h2>Movimentações recentes</h2><button class="button-link" type="button" data-view="finance">Ver financeiro →</button></div><article class="panel"><div class="table-wrap"><table class="data-table"><thead><tr><th>DATA</th><th>DESCRIÇÃO</th><th>CATEGORIA</th><th>CONTA</th><th>TIPO</th><th>VALOR</th></tr></thead><tbody>${transactionRows(recent)}</tbody></table></div></article>`;
  }

  function inventoryView() {
    const products = activeProducts().filter(product => `${product.name} ${product.sku || ""}`.toLocaleLowerCase("pt-BR").includes(state.search.toLocaleLowerCase("pt-BR")));
    const actions = `${actionButton("adjust-stock", "Ajustar estoque", "button-quiet", "↕")}${actionButton("add-product", "Novo produto", "button-primary", "＋")}`;
    const body = products.length ? products.map(product => {
      const stock = FinanceData.stockOnHand(state.data, product.id);
      const warning = stock <= Number(product.minStock || 0);
      const image = product.imageDataUrl && product.imageDataUrl.startsWith("data:image/") ? `<img class="product-thumb" src="${esc(product.imageDataUrl)}" alt="">` : `<span class="product-thumb product-thumb-placeholder">▦</span>`;
      return `<tr><td><div class="product-cell">${image}<div><strong>${esc(product.name)}</strong><div class="metric-foot">${esc(product.sku || "Sem código")}</div></div></div></td><td>${money(product.salePrice)}</td><td><strong>${quantity(stock)} ${esc(product.unit || "un.")}</strong></td><td>${quantity(product.minStock || 0)}</td><td><span class="badge ${warning ? (stock <= 0 ? "badge-red" : "badge-amber") : "badge-green"}">${warning ? (stock <= 0 ? "Sem estoque" : "Estoque baixo") : "Disponível"}</span></td><td><div class="table-actions"><button class="text-button" data-action="edit-product" data-id="${esc(product.id)}">Editar</button><button class="text-button" data-action="sell-product" data-id="${esc(product.id)}">Vender</button><button class="text-button danger" data-action="delete-product" data-id="${esc(product.id)}">Remover</button></div></td></tr>`;
    }).join("") : `<tr><td colspan="6">${emptyBlock("▦", state.search ? "Nenhum produto encontrado" : "Seu estoque está vazio", state.search ? "Tente buscar por outro nome ou código." : "Cadastre seus produtos e acompanhe quantidades, preços e imagens.", state.search ? "" : actionButton("add-product", "Cadastrar primeiro produto", "button-primary button-small", "＋"))}</td></tr>`;
    return titleBlock("Produtos", "Estoque", "Cadastre produtos, acompanhe quantidades e corrija entradas e saídas.", actions) +
      `<article class="panel"><div class="inventory-toolbar"><label class="search-field"><span>⌕</span><input id="productSearch" type="search" placeholder="Buscar produto ou código" value="${esc(state.search)}" aria-label="Buscar produto"></label><span class="badge badge-neutral">${products.length} produto(s)</span></div><div class="table-wrap"><table class="data-table"><thead><tr><th>PRODUTO</th><th>PREÇO DE VENDA</th><th>QUANTIDADE</th><th>ESTOQUE MÍNIMO</th><th>SITUAÇÃO</th><th>AÇÕES</th></tr></thead><tbody>${body}</tbody></table></div></article>`;
  }

  function purchaseView() {
    const purchases = rows("purchase").sort((a, b) => String(b.date).localeCompare(String(a.date)));
    const accounts = new Map(activeAccounts().map(account => [account.id, account.name]));
    const body = purchases.length ? purchases.map(purchase => `<tr><td>${readableDate(purchase.date)}</td><td><strong>${esc(purchase.supplier || "Compra de estoque")}</strong><div class="metric-foot">${(purchase.items || []).length} item(ns)</div></td><td>${esc(accounts.get(purchase.accountId) || "Conta removida")}</td><td>${money(purchase.total)}</td><td><span class="badge badge-green">Estoque atualizado</span></td></tr>`).join("") : `<tr><td colspan="5">${emptyBlock("＋", "Nenhuma compra registrada", "Ao salvar uma compra, os itens entram no estoque e o valor sai da conta escolhida.", actionButton("new-purchase", "Registrar primeira compra", "button-primary button-small", "＋"))}</td></tr>`;
    return titleBlock("Entrada de mercadoria", "Compras", "Cada compra aumenta o estoque e gera uma saída no caixa da loja.", actionButton("new-purchase", "Registrar compra", "button-primary", "＋")) +
      `<article class="panel"><div class="table-wrap"><table class="data-table"><thead><tr><th>DATA</th><th>FORNECEDOR / COMPRA</th><th>CONTA DE PAGAMENTO</th><th>TOTAL</th><th>ESTOQUE</th></tr></thead><tbody>${body}</tbody></table></div></article>`;
  }

  function financeView() {
    const all = activeTransactions();
    const filtered = all.filter(tx => state.financeFilter === "all" || tx.type === state.financeFilter);
    const data = summary();
    const categories = activeCategories();
    const budgets = rows("budget").filter(budget => budget.month === monthKey(state.month));
    const accounts = activeAccounts();
    const catMap = new Map(categories.map(category => [category.id, category.name]));
    return titleBlock("Caixa da loja", "Financeiro", "Contas, transações, categorias e limites mensais.", `${actionButton("add-account", "Nova conta", "button-quiet", "＋")}${actionButton("add-transaction", "Nova movimentação", "button-primary", "↗")}`) +
      `<section class="metric-grid">${metric("Entradas no mês", data.income, "↗")}${metric("Saídas no mês", data.expense, "↘", "red")}${metric("Saldo disponível", data.cash, "⌂", "blue")}${metric("Investimentos", data.investments, "◈", "amber")}</section>` +
      `<article class="panel"><div class="panel-header"><div><h2>Movimentações</h2><div class="panel-subtitle">${all.length} registro(s) nesta loja</div></div><div class="filter-bar"><select id="financeFilter" aria-label="Filtrar tipo"><option value="all" ${state.financeFilter === "all" ? "selected" : ""}>Todos os tipos</option><option value="Income" ${state.financeFilter === "Income" ? "selected" : ""}>Entradas</option><option value="Expense" ${state.financeFilter === "Expense" ? "selected" : ""}>Saídas</option></select>${monthSwitcher()}</div></div><div class="table-wrap"><table class="data-table"><thead><tr><th>DATA</th><th>DESCRIÇÃO</th><th>CATEGORIA</th><th>CONTA</th><th>TIPO</th><th>VALOR</th><th></th></tr></thead><tbody>${filtered.length ? filtered.map(tx => {
        const linked = Boolean(tx.originId);
        const categoryName = catMap.get(tx.categoryId) || (linked && tx.originType === "purchase" ? "Compras" : "Sem categoria");
        return `<tr><td>${readableDate(tx.date)}</td><td><strong>${esc(tx.description)}</strong></td><td>${esc(categoryName)}</td><td>${esc(accounts.find(account => account.id === tx.accountId)?.name || "Conta removida")}</td><td><span class="badge ${tx.type === "Income" ? "badge-green" : "badge-red"}">${tx.type === "Income" ? "Entrada" : "Saída"}</span></td><td class="${tx.type === "Income" ? "green-text" : "red-text"}"><strong>${money(tx.amount)}</strong></td><td>${linked ? `<span class="badge badge-neutral">Automático</span>` : `<button class="text-button danger" data-action="delete-transaction" data-id="${esc(tx.id)}">Excluir</button>`}</td></tr>`;
      }).join("") : `<tr><td colspan="7" class="muted">Nenhuma movimentação encontrada.</td></tr>`}</tbody></table></div></article>` +
      `<div class="split-panels" style="margin-top:16px"><article class="panel"><div class="panel-header"><div><h2>Contas</h2><div class="panel-subtitle">Saldo inicial somado às movimentações</div></div><button class="button-link" type="button" data-action="add-account">＋ Adicionar</button></div>${accountList(accounts, true)}</article><article class="panel"><div class="panel-header"><div><h2>Categorias e orçamentos</h2><div class="panel-subtitle">Limites de ${esc(monthLabel(state.month))}</div></div><button class="button-link" type="button" data-action="add-category">＋ Categoria</button></div>${budgets.length ? budgets.map(budget => {
        const spent = all.filter(tx => tx.type === "Expense" && tx.categoryId === budget.categoryId && tx.date.startsWith(budget.month)).reduce((sum, tx) => sum + Number(tx.amount), 0);
        const percent = Math.min(100, spent / Math.max(1, Number(budget.limitAmount)) * 100);
        return `<div style="margin:13px 0"><div class="metric-top"><span>${esc(catMap.get(budget.categoryId) || "Categoria")}</span><strong>${money(spent)} / ${money(budget.limitAmount)}</strong></div><div style="height:7px;border-radius:10px;background:var(--panel-2);margin-top:7px"><div style="height:100%;width:${percent}%;border-radius:10px;background:${percent >= 90 ? "var(--red)" : "var(--green)"}"></div></div><button class="text-button danger" data-action="delete-budget" data-id="${esc(budget.id)}">Remover limite</button></div>`;
      }).join("") : `<p class="muted">Ainda não há limites para este mês.</p>`}<div class="setting-actions"><button class="button button-quiet button-small" type="button" data-action="add-budget">Definir orçamento</button><button class="button button-quiet button-small" type="button" data-action="manage-categories">Gerenciar categorias</button></div></article></div>`;
  }

  function reportsView() {
    const data = summary();
    const expenses = monthTransactions().filter(tx => tx.type === "Expense");
    const income = monthTransactions().filter(tx => tx.type === "Income");
    const categories = new Map(activeCategories().map(category => [category.id, category.name]));
    const groups = new Map();
    for (const tx of expenses) {
      const label = categories.get(tx.categoryId) || (tx.originType === "purchase" ? "Compras de estoque" : "Outros");
      groups.set(label, (groups.get(label) || 0) + Number(tx.amount));
    }
    const top = [...groups.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
    const total = top[0]?.[1] || 1;
    return titleBlock("Análise da loja", "Relatórios", "Resumo mensal do caixa e do valor parado em produtos.", monthSwitcher()) +
      `<section class="metric-grid">${metric("Entradas", income.reduce((sum, tx) => sum + Number(tx.amount), 0), "↗")}${metric("Saídas", expenses.reduce((sum, tx) => sum + Number(tx.amount), 0), "↘", "red")}${metric("Resultado do mês", data.income - data.expense, "∑", "blue")}${metric("Valor em estoque", data.stockValue, "▦", "amber")}</section>` +
      `<section class="split-panels"><article class="panel"><div class="panel-header"><div><h2>Saídas por categoria</h2><div class="panel-subtitle">Gastos registrados em ${esc(monthLabel(state.month))}</div></div></div>${top.length ? top.map(([label, amount]) => `<div style="margin:16px 0"><div class="metric-top"><strong>${esc(label)}</strong><span>${money(amount)}</span></div><div style="height:8px;border-radius:10px;background:var(--panel-2);margin-top:7px"><div style="width:${Math.max(3, amount / total * 100)}%;height:100%;border-radius:10px;background:var(--green)"></div></div></div>`).join("") : emptyBlock("↘", "Sem saídas neste mês", "As despesas aparecerão aqui depois do primeiro lançamento.")}</article><article class="panel"><div class="panel-header"><div><h2>Valor por produto</h2><div class="panel-subtitle">Quantidade em estoque × custo cadastrado</div></div></div>${data.products.length ? `<div class="account-list">${data.products.slice().sort((a, b) => FinanceData.stockOnHand(state.data, b.id) * Number(b.costPrice || 0) - FinanceData.stockOnHand(state.data, a.id) * Number(a.costPrice || 0)).slice(0, 8).map(product => `<div class="account-row"><div class="account-main"><strong>${esc(product.name)}</strong><small>${quantity(FinanceData.stockOnHand(state.data, product.id))} ${esc(product.unit || "un.")}</small></div><div class="account-balance">${money(Math.max(0, FinanceData.stockOnHand(state.data, product.id)) * Number(product.costPrice || 0))}</div></div>`).join("")}</div>` : emptyBlock("▦", "Sem produtos", "Cadastre produtos para ver o valor do estoque.")}</article></section>`;
  }

  function driveStatusText(connection, local) {
    if (!local.drive.folderId) return connection.connected ? "Google conectado · escolha uma pasta" : `${local.pendingEvents.length ? `${local.pendingEvents.length} alteração(ões) local(is)` : "Somente neste dispositivo"}`;
    if (!connection.connected) return "Drive vinculado · reconecte para atualizar";
    return local.pendingEvents.length ? `Drive · ${local.pendingEvents.length} alteração(ões) para enviar` : `Drive conectado${connection.email ? ` · ${connection.email}` : ""}`;
  }

  function settingsView() {
    const drive = state.data.drive;
    const connection = FinanceDrive.getConnection();
    const config = FinanceDrive.getConfig();
    const stores = visibleStores();
    const active = currentStore();
    const userStoreRows = stores.map(store => `<div class="setting-row"><div><strong>${esc(store.name)}</strong><small>${esc(store.document || "Loja")}${store.id === storeId() ? " · ativa" : ""}</small></div><div class="setting-actions">${store.id !== storeId() ? `<button class="text-button" data-action="activate-store" data-id="${esc(store.id)}">Abrir</button>` : ""}<button class="text-button" data-action="edit-store" data-id="${esc(store.id)}">Editar</button>${stores.length > 1 ? `<button class="text-button danger" data-action="delete-store" data-id="${esc(store.id)}">Remover</button>` : ""}</div></div>`).join("");
    const accountSettings = active ? `<article class="panel settings-section"><h2>Contas da loja</h2><p>O saldo é calculado pelo saldo inicial e pelas movimentações registradas.</p>${accountList(activeAccounts(), true)}</article>` : "";
    const categorySettings = active ? `<article class="panel settings-section" id="categoryManager"><div class="panel-header"><div><h2>Categorias</h2><div class="panel-subtitle">Categorias são separadas por loja.</div></div><button class="button button-quiet button-small" type="button" data-action="add-category">＋ Categoria</button></div>${activeCategories().map(category => `<div class="setting-row"><div><strong>${esc(category.name)}</strong><small>${category.isIncome ? "Entrada" : "Despesa"}</small></div><button class="text-button danger" data-action="delete-category" data-id="${esc(category.id)}">Remover</button></div>`).join("") || `<p class="muted">Nenhuma categoria cadastrada.</p>`}</article>` : "";
    const connectedText = connection.connected ? `Conectado${connection.email ? ` como ${connection.email}` : ""}` : drive.folderId ? "Pasta escolhida. Conecte o Drive novamente para atualizar." : "Ainda não conectado";
    const folderButtons = connection.connected ? `<button class="button button-quiet button-small" type="button" data-action="choose-drive-folder">Escolher pasta</button><button class="button button-quiet button-small" type="button" data-action="create-drive-folder">Criar pasta compartilhada</button>` : `<button class="button button-primary button-small" type="button" data-action="connect-drive">Conectar Google Drive</button>`;
    return titleBlock("Preferências", "Configurações", "Gerencie lojas, sincronização, contas e cópias locais.") +
      `<div class="settings-grid"><article class="panel settings-section app-update-section"><div class="panel-header"><div><h2>Instalação e atualizações</h2><div class="panel-subtitle">FinanceFlow ${esc(window.FINANCEFLOW_CONFIG?.appLabel || "0.1 BETA")}</div></div><span class="badge badge-amber">BETA</span></div><p id="appUpdateStatus" aria-live="polite">Instale no dispositivo ou baixe o instalador do Windows. O app verifica atualizações por aqui.</p><div class="setting-actions"><button class="button button-primary button-small" type="button" data-action="install-app" id="installAppButton">Instalar no dispositivo</button><button class="button button-quiet button-small" type="button" data-action="check-app-updates" id="checkAppUpdatesButton">Verificar atualizações</button><button class="button button-quiet button-small" type="button" data-action="download-app-update" id="downloadAppUpdateButton" hidden>Baixar atualização</button><button class="button button-primary button-small" type="button" data-action="apply-app-update" id="applyAppUpdateButton" hidden>Reiniciar e atualizar</button><a class="button button-quiet button-small" href="https://github.com/KaykyFerro/FinanceFlow/releases/latest" target="_blank" rel="noopener noreferrer">Instalador Windows</a></div><p class="help-text" id="appVersionLabel">Versão ${esc(window.FINANCEFLOW_CONFIG?.appVersion || "0.1.0-beta.1")} · novas versões chegam pelo GitHub.</p></article><article class="panel settings-section"><h2>Lojas</h2><p>Os cadastros, produtos, estoque e movimentações de cada loja são independentes. As configurações também são sincronizadas no Drive.</p>${userStoreRows || `<div class="empty-state">Nenhuma loja cadastrada.</div>`}<div class="setting-actions" style="margin-top:12px"><button class="button button-primary button-small" type="button" data-action="add-store">＋ Adicionar loja</button>${active ? `<button class="button button-quiet button-small" type="button" data-action="edit-store" data-id="${esc(active.id)}">Editar loja ativa</button>` : ""}</div></article>` +
      `<article class="panel settings-section"><h2>Google Drive</h2><p>Vincule uma pasta compartilhada. O FinanceFlow envia alterações em arquivos separados para que dois dispositivos possam gravar ao mesmo tempo sem substituir o arquivo um do outro.</p><div class="drive-card"><div class="drive-card-header"><div><strong>${esc(connectedText)}</strong><small>${drive.folderName ? `Pasta: ${esc(drive.folderName)}` : "Sem pasta selecionada"}</small></div><span class="badge ${connection.connected && drive.folderId ? "badge-green" : "badge-neutral"}">${connection.connected && drive.folderId ? "Sincronização ativa" : "Drive local"}</span></div><div class="drive-actions">${folderButtons}${drive.folderId ? `<button class="button button-quiet button-small" type="button" data-action="import-drive">Importar todas as lojas do Drive</button><button class="button button-quiet button-small" type="button" data-action="open-drive-folder">Abrir pasta no Drive</button>` : ""}</div>${drive.lastSyncAt ? `<p class="help-text">Última atualização: ${readableDate(drive.lastSyncAt)} ${new Date(drive.lastSyncAt).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}</p>` : ""}</div><div class="notice" style="margin-top:12px">Para usar em dois dispositivos: compartilhe esta pasta com a outra conta Google e, no outro dispositivo, conecte a conta e selecione a mesma pasta. O FinanceFlow atualiza sozinho a cada 15 segundos enquanto a conexão estiver ativa. O botão “Atualizar agora” faz uma sincronização manual.</div></article>` +
      `<article class="panel settings-section"><h2>Credenciais do aplicativo Google</h2><p>Necessárias para autorizar o Drive e abrir o seletor de pasta. Esses valores identificam o app; não inclua um segredo OAuth aqui.</p><form id="googleConfigForm" class="inline-form"><div class="field"><label for="googleClientId">ID do cliente OAuth</label><input id="googleClientId" name="googleClientId" autocomplete="off" value="${esc(config.googleClientId)}" placeholder="000000000000-....apps.googleusercontent.com"></div><div class="config-grid"><div class="field"><label for="googleApiKey">Chave da API</label><input id="googleApiKey" name="googleApiKey" type="password" autocomplete="off" value="${esc(config.googleApiKey)}" placeholder="Chave restrita às APIs Drive e Picker"></div><div class="field"><label for="googleProjectNumber">Número do projeto Google</label><input id="googleProjectNumber" name="googleProjectNumber" inputmode="numeric" autocomplete="off" value="${esc(config.googleProjectNumber)}" placeholder="Número do projeto Cloud"></div></div><div class="setting-actions"><button class="button button-primary button-small" type="submit">Salvar configuração</button>${connection.connected ? `<button class="button button-quiet button-small" type="button" data-action="connect-drive">Trocar conta Google</button>` : ""}</div></form><div class="notice warning" style="margin-top:12px">Ative Google Drive API e Google Picker API no mesmo projeto Cloud. Cadastre os endereços autorizados do GitHub Pages e do servidor local, como <code>http://localhost:8000</code>.</div></article>` +
      `<article class="panel settings-section"><h2>Dados neste dispositivo</h2><p>O FinanceFlow continua funcionando sem conexão com o Drive. Faça uma cópia JSON para transferir dados ou manter um backup independente.</p><div class="setting-actions"><button class="button button-quiet button-small" type="button" data-action="export-backup">Baixar backup</button><button class="button button-quiet button-small" type="button" data-action="import-backup">Importar backup</button><input class="visually-hidden" id="backupFile" type="file" accept="application/json,.json"></div><div class="setting-row"><div><strong>Tema</strong><small>Claro, escuro ou automático conforme o dispositivo.</small></div><select id="themeSelect" aria-label="Tema"><option value="light">Claro</option><option value="dark">Escuro</option><option value="system">Automático</option></select></div><p class="help-text">Os dados locais são mantidos no navegador e não exigem cadastro nem senha do FinanceFlow.</p></article>${accountSettings}${categorySettings}</div>`;
  }

  function noStoreView() {
    const drive = state.data.drive;
    const configured = FinanceDrive.hasConfig();
    return `<div class="empty-state" style="padding:90px 20px"><div class="brand-mark" style="margin:0 auto 18px">F</div><div class="eyebrow">FinanceFlow</div><h1 style="font-size:26px;margin:0 0 8px">Sua loja começa aqui</h1><p>Crie uma loja neste dispositivo ou conecte o Drive para importar as configurações e os dados de uma loja já compartilhada.</p><div class="setting-actions" style="justify-content:center"><button class="button button-primary" type="button" data-action="add-store">＋ Criar primeira loja</button>${configured ? `<button class="button button-quiet" type="button" data-action="connect-drive">Conectar Google Drive</button>` : `<button class="button button-quiet" type="button" data-view="settings">Configurar Google Drive</button>`}</div>${drive.folderId ? `<p style="margin-top:15px">Uma pasta do Drive está vinculada neste dispositivo. <button class="button-link" type="button" data-action="import-drive">Importar lojas e configurações</button></p>` : ""}</div>`;
  }

  function render() {
    if (!state.data) return;
    const stores = visibleStores();
    if (!stores.some(store => store.id === state.data.activeStoreId)) {
      state.data.activeStoreId = stores[0]?.id || "";
      FinanceData.setActiveStore(state.data.activeStoreId).catch(() => {});
    }
    renderStoreSelector();
    document.querySelectorAll("[data-view]").forEach(button => button.classList.toggle("active", button.dataset.view === state.view));
    const root = document.getElementById("viewRoot");
    if (!currentStore() && state.view !== "settings") root.innerHTML = noStoreView();
    else {
      const views = { dashboard: dashboardView, inventory: inventoryView, purchases: purchaseView, finance: financeView, reports: reportsView, settings: settingsView };
      root.innerHTML = state.view === "settings" ? settingsView() : (views[state.view] || dashboardView)();
    }
    if (state.view === "settings") {
      document.getElementById("themeSelect").value = localStorage.getItem("financeflow.theme") || "system";
    }
    const connection = FinanceDrive.getConnection();
    setSyncStatus({ state: connection.connected && state.data.drive.folderId ? "connected" : state.data.pendingEvents.length ? "pending" : "local", message: driveStatusText(connection, state.data) });
    window.FinanceFlowInstaller?.refreshUI();
  }

  function showToast(message, isError = false) {
    const toast = document.getElementById("toast");
    toast.textContent = message;
    toast.className = `toast show${isError ? " error" : ""}`;
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => { toast.className = "toast"; }, 3600);
  }

  async function refreshFromStorage() {
    state.data = FinanceData.snapshot();
    render();
  }

  async function commit(specs, message) {
    state.data = await FinanceData.commit(specs);
    render();
    if (message) showToast(message);
    setTimeout(() => FinanceDrive.syncNow({ userInitiated: false }).catch(() => {}), 400);
  }

  function openModal(title, subtitle, body, formId = "") {
    const content = document.getElementById("modalContent");
    content.innerHTML = `<div class="modal-header"><div><h2 id="modalTitle">${esc(title)}</h2>${subtitle ? `<p>${esc(subtitle)}</p>` : ""}</div><button class="modal-close" type="button" data-close-modal aria-label="Fechar">×</button></div>${formId ? `<form class="modal-form" id="${esc(formId)}">${body}</form>` : body}`;
    const modal = document.getElementById("modal");
    modal.classList.add("open");
    modal.setAttribute("aria-hidden", "false");
    const first = modal.querySelector("input:not([type=hidden]),select,button");
    first?.focus();
  }

  function closeModal() {
    const modal = document.getElementById("modal");
    modal.classList.remove("open");
    modal.setAttribute("aria-hidden", "true");
    document.getElementById("modalContent").innerHTML = "";
  }

  function modalFooter(label = "Salvar") {
    return `<div class="modal-footer"><button class="button button-quiet" type="button" data-close-modal>Cancelar</button><button class="button button-primary" type="submit">${esc(label)}</button></div>`;
  }

  function openStoreForm(existing = null) {
    const store = existing || {};
    const body = `<div class="form-grid"><div class="field full"><label>Nome da loja</label><input name="name" required maxlength="80" value="${esc(store.name || "")}" placeholder="Ex.: Loja Centro"></div><div class="field"><label>CNPJ ou documento (opcional)</label><input name="document" maxlength="24" value="${esc(store.document || "")}" placeholder="00.000.000/0000-00"></div><div class="field"><label>Telefone (opcional)</label><input name="phone" maxlength="32" value="${esc(store.phone || "")}" placeholder="(11) 0000-0000"></div><div class="field"><label>Moeda</label><select name="currency"><option value="BRL" selected>Real brasileiro (BRL)</option></select></div><div class="field"><label>Alerta de estoque baixo</label><input name="lowStockDefault" type="number" min="0" step="1" value="${esc(store.lowStockDefault ?? 2)}"></div><div class="field full"><label>Endereço (opcional)</label><input name="address" maxlength="160" value="${esc(store.address || "")}" placeholder="Rua, número, cidade"></div></div>${modalFooter(existing ? "Salvar loja" : "Criar loja")}`;
    openModal(existing ? "Editar loja" : "Nova loja", "As configurações são compartilhadas quando esta loja estiver no Drive.", body, "storeForm");
    document.getElementById("storeForm").dataset.id = existing?.id || "";
  }

  function seedStore(name, settings) {
    const id = FinanceData.makeId();
    const store = { id, name, document: settings.document || "", phone: settings.phone || "", address: settings.address || "", currency: "BRL", lowStockDefault: Number(settings.lowStockDefault || 2), createdAt: new Date().toISOString() };
    const account = { id: FinanceData.makeId(), storeId: id, name: "Caixa principal", institution: "Dinheiro", type: "Cash", openingBalance: 0 };
    const defaultCategories = [
      { name: "Vendas", isIncome: true, color: "#0d8b67" },
      { name: "Outras entradas", isIncome: true, color: "#4b78d1" },
      { name: "Compras", isIncome: false, color: "#df8059" },
      { name: "Despesas da loja", isIncome: false, color: "#c94f5d" }
    ].map(category => ({ id: FinanceData.makeId(), storeId: id, ...category }));
    const specs = [
      { entityType: "store", entityId: id, storeId: id, payload: store },
      { entityType: "account", entityId: account.id, storeId: id, payload: account },
      ...defaultCategories.map(category => ({ entityType: "category", entityId: category.id, storeId: id, payload: category }))
    ];
    return { id, specs };
  }

  function openProductForm(existing = null) {
    if (!currentStore()) return openStoreForm();
    const product = existing || {};
    const preview = product.imageDataUrl?.startsWith("data:image/") ? product.imageDataUrl : "";
    const body = `<div class="field"><label>Nome do produto</label><input name="name" required maxlength="100" value="${esc(product.name || "")}" placeholder="Ex.: Café especial 250 g"></div><div class="form-grid"><div class="field"><label>Código / SKU (opcional)</label><input name="sku" maxlength="50" value="${esc(product.sku || "")}" placeholder="Ex.: CAF-250"></div><div class="field"><label>Unidade</label><select name="unit"><option value="un." ${product.unit === "un." || !product.unit ? "selected" : ""}>Unidade</option><option value="kg" ${product.unit === "kg" ? "selected" : ""}>Quilograma</option><option value="g" ${product.unit === "g" ? "selected" : ""}>Grama</option><option value="L" ${product.unit === "L" ? "selected" : ""}>Litro</option><option value="mL" ${product.unit === "mL" ? "selected" : ""}>Mililitro</option><option value="cx" ${product.unit === "cx" ? "selected" : ""}>Caixa</option></select></div><div class="field"><label>Custo por unidade</label><input name="costPrice" type="number" min="0" step="0.01" required value="${esc(product.costPrice ?? "0.00")}"></div><div class="field"><label>Preço de venda</label><input name="salePrice" type="number" min="0" step="0.01" required value="${esc(product.salePrice ?? "0.00")}"></div>${existing ? "" : `<div class="field"><label>Quantidade inicial</label><input name="openingStock" type="number" min="0" step="0.001" value="0"></div>`}<div class="field"><label>Estoque mínimo</label><input name="minStock" type="number" min="0" step="0.001" value="${esc(product.minStock ?? currentStore().lowStockDefault ?? 2)}"></div><div class="field full"><label>Foto do produto</label><div class="image-picker"><img id="productImagePreview" class="image-preview" src="${esc(preview)}" alt="Prévia da imagem"><input name="image" id="productImage" type="file" accept="image/*"><input name="imageDataUrl" type="hidden" value="${esc(preview)}"><button class="text-button danger" type="button" data-action="clear-product-image">Remover imagem</button></div><span class="help-text">A foto é reduzida para economizar espaço no dispositivo e no Drive.</span></div></div>${modalFooter(existing ? "Salvar produto" : "Adicionar produto")}`;
    openModal(existing ? "Editar produto" : "Novo produto", "O estoque inicial é separado das próximas entradas e saídas.", body, "productForm");
    document.getElementById("productForm").dataset.id = existing?.id || "";
  }

  function openAccountForm(existing = null) {
    const account = existing || {};
    const body = `<div class="form-grid"><div class="field"><label>Nome da conta</label><input name="name" required maxlength="80" value="${esc(account.name || "")}" placeholder="Ex.: Conta da loja"></div><div class="field"><label>Instituição / referência</label><input name="institution" maxlength="80" value="${esc(account.institution || "")}" placeholder="Banco, caixa, carteira"></div><div class="field"><label>Tipo</label><select name="type"><option value="Checking" ${account.type === "Checking" ? "selected" : ""}>Conta corrente</option><option value="Savings" ${account.type === "Savings" ? "selected" : ""}>Poupança</option><option value="Cash" ${account.type === "Cash" ? "selected" : ""}>Dinheiro / caixa</option><option value="Wallet" ${account.type === "Wallet" ? "selected" : ""}>Carteira</option><option value="Investment" ${account.type === "Investment" ? "selected" : ""}>Investimento</option></select></div>${existing ? "" : `<div class="field"><label>Saldo inicial</label><input name="openingBalance" type="number" step="0.01" value="0.00"></div>`}</div>${modalFooter(existing ? "Salvar conta" : "Adicionar conta")}`;
    openModal(existing ? "Editar conta" : "Nova conta", existing ? "O histórico de transações será mantido." : "O saldo inicial é usado para calcular o saldo atual.", body, "accountForm");
    document.getElementById("accountForm").dataset.id = existing?.id || "";
  }

  function openTransactionForm() {
    if (!activeAccounts().length) return openAccountForm();
    const categories = activeCategories();
    const body = `<div class="form-grid"><div class="field"><label>Tipo</label><select name="type"><option value="Expense">Saída</option><option value="Income">Entrada</option></select></div><div class="field"><label>Valor</label><input name="amount" type="number" min="0.01" step="0.01" required></div><div class="field full"><label>Descrição</label><input name="description" maxlength="140" required placeholder="Ex.: Compra de material"></div><div class="field"><label>Data</label><input name="date" type="date" value="${today()}" required></div><div class="field"><label>Conta</label><select name="accountId">${activeAccounts().map(account => `<option value="${esc(account.id)}">${esc(account.name)}</option>`).join("")}</select></div><div class="field"><label>Categoria</label><select name="categoryId"><option value="">Sem categoria</option>${categories.map(category => `<option value="${esc(category.id)}">${esc(category.name)}</option>`).join("")}</select></div><div class="field full"><label>Observação</label><textarea name="notes" maxlength="500" placeholder="Opcional"></textarea></div></div>${modalFooter("Salvar movimentação")}`;
    openModal("Nova movimentação", "Registre uma entrada ou saída na conta da loja.", body, "transactionForm");
  }

  function openCategoryForm() {
    const body = `<div class="field"><label>Nome da categoria</label><input name="name" required maxlength="60" placeholder="Ex.: Embalagem"></div><div class="form-grid"><div class="field"><label>Tipo</label><select name="isIncome"><option value="false">Despesa</option><option value="true">Entrada</option></select></div><div class="field"><label>Cor</label><input name="color" type="color" value="#0d8b67"></div></div>${modalFooter("Criar categoria")}`;
    openModal("Nova categoria", "Use categorias consistentes para facilitar os relatórios.", body, "categoryForm");
  }

  function openBudgetForm() {
    const categories = activeCategories().filter(category => !category.isIncome);
    if (!categories.length) return openCategoryForm();
    const body = `<div class="form-grid"><div class="field full"><label>Categoria</label><select name="categoryId">${categories.map(category => `<option value="${esc(category.id)}">${esc(category.name)}</option>`).join("")}</select></div><div class="field"><label>Limite mensal</label><input name="limitAmount" type="number" min="0.01" step="0.01" required></div><div class="field"><label>Mês</label><input name="month" type="month" value="${monthKey(state.month)}" required></div></div>${modalFooter("Salvar orçamento")}`;
    openModal("Definir orçamento", "Você pode ajustar o limite no próximo mês.", body, "budgetForm");
  }

  function purchaseLine() {
    const productOptions = activeProducts().map(product => `<option value="${esc(product.id)}" data-cost="${esc(product.costPrice || 0)}">${esc(product.name)}</option>`).join("");
    return `<div class="purchase-line"><div class="field"><label>Produto</label><select class="purchase-product" required><option value="">Escolha</option>${productOptions}</select></div><div class="field"><label>Qtd.</label><input class="purchase-quantity" type="number" min="0.001" step="0.001" value="1" required></div><div class="field"><label>Custo un.</label><input class="purchase-cost" type="number" min="0.01" step="0.01" value="0.00" required></div><button class="mini-remove" type="button" data-remove-line aria-label="Remover item">×</button></div>`;
  }

  function updatePurchaseTotal() {
    const total = [...document.querySelectorAll(".purchase-line")].reduce((sum, line) => sum + Number(line.querySelector(".purchase-quantity")?.value || 0) * Number(line.querySelector(".purchase-cost")?.value || 0), 0);
    const output = document.getElementById("purchaseTotal");
    if (output) output.textContent = money(total);
  }

  function openPurchaseForm() {
    if (!activeProducts().length) return openProductForm();
    if (!cashAccounts().length) return openAccountForm();
    const body = `<div class="form-grid"><div class="field"><label>Fornecedor (opcional)</label><input name="supplier" maxlength="100" placeholder="Nome do fornecedor"></div><div class="field"><label>Data da compra</label><input name="date" type="date" value="${today()}" required></div><div class="field full"><label>Conta que será descontada</label><select name="accountId">${cashAccounts().map(account => `<option value="${esc(account.id)}">${esc(account.name)} · ${money(FinanceData.accountBalance(state.data, account))}</option>`).join("")}</select></div></div><div><div class="panel-header" style="margin:8px 0"><h2>Produtos comprados</h2><button class="button button-quiet button-small" type="button" data-add-line>＋ Adicionar item</button></div><div class="purchase-lines" id="purchaseLines">${purchaseLine()}</div></div><div class="summary-box"><span>Total da compra</span><strong id="purchaseTotal">${money(0)}</strong></div><div class="field"><label>Observações (opcional)</label><textarea name="notes" maxlength="500"></textarea></div>${modalFooter("Comprar e atualizar estoque")}`;
    openModal("Registrar compra", "A quantidade entra no estoque e o total é lançado como saída na conta escolhida.", body, "purchaseForm");
    updatePurchaseTotal();
  }

  function openAdjustForm(product = null) {
    const products = activeProducts();
    if (!products.length) return openProductForm();
    const options = products.map(item => `<option value="${esc(item.id)}" ${item.id === product?.id ? "selected" : ""}>${esc(item.name)} · atual ${quantity(FinanceData.stockOnHand(state.data, item.id))}</option>`).join("");
    const body = `<div class="form-grid"><div class="field full"><label>Produto</label><select name="productId">${options}</select></div><div class="field"><label>Tipo de ajuste</label><select name="direction"><option value="in">Entrada</option><option value="out">Saída</option></select></div><div class="field"><label>Quantidade</label><input name="quantity" type="number" min="0.001" step="0.001" required></div><div class="field full"><label>Motivo</label><input name="reason" maxlength="120" required placeholder="Ex.: contagem, perda, devolução"></div></div>${modalFooter("Salvar ajuste")}`;
    openModal("Ajustar estoque", "Ajustes registram um movimento e preservam o histórico de entradas e saídas.", body, "adjustForm");
  }

  function openSaleForm(product) {
    if (!cashAccounts().length) return openAccountForm();
    const stock = FinanceData.stockOnHand(state.data, product.id);
    if (stock <= 0) return showToast("Este produto está sem estoque para venda.", true);
    const body = `<input type="hidden" name="productId" value="${esc(product.id)}"><div class="notice">${esc(product.name)} · disponível: ${quantity(stock)} ${esc(product.unit || "un.")}</div><div class="form-grid"><div class="field"><label>Quantidade</label><input name="quantity" type="number" min="0.001" max="${esc(stock)}" step="0.001" value="1" required></div><div class="field"><label>Preço por unidade</label><input name="unitPrice" type="number" min="0.01" step="0.01" value="${esc(product.salePrice || 0)}" required></div><div class="field"><label>Data da venda</label><input name="date" type="date" value="${today()}" required></div><div class="field"><label>Conta que recebe</label><select name="accountId">${cashAccounts().map(account => `<option value="${esc(account.id)}">${esc(account.name)}</option>`).join("")}</select></div></div>${modalFooter("Registrar venda")}`;
    openModal("Vender produto", "A venda reduz o estoque e registra uma entrada no caixa.", body, "saleForm");
  }

  async function compressImage(file) {
    if (!file) return "";
    if (!file.type.startsWith("image/")) throw new Error("Escolha um arquivo de imagem.");
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      const size = 640;
      const scale = Math.min(1, size / Math.max(image.naturalWidth, image.naturalHeight));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/jpeg", 0.76));
      if (!blob) throw new Error("Não foi possível preparar a imagem do produto.");
      return await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(new Error("Não foi possível ler a imagem escolhida."));
        reader.readAsDataURL(blob);
      });
    } finally { URL.revokeObjectURL(url); }
  }

  function exportBackup() {
    const backup = FinanceData.backupSnapshot(state.data);
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `financeflow-backup-${today()}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
    showToast("Backup baixado.");
  }

  async function connectDrive() {
    try {
      await FinanceDrive.connect();
      await FinanceDrive.syncNow({ userInitiated: false, full: true });
      state.data = FinanceData.snapshot();
      render();
      showToast("Google Drive conectado.");
    } catch (error) { showToast(error.message, true); }
  }

  async function importDrive() {
    try {
      const result = await FinanceDrive.syncNow({ userInitiated: true, full: true });
      state.data = FinanceData.snapshot();
      const available = visibleStores();
      if (!currentStore() && available.length) await FinanceData.setActiveStore(available[0].id);
      state.data = FinanceData.snapshot();
      render();
      showToast(`${available.length} loja(s) disponível(is); ${result.imported || 0} atualização(ões) importada(s).`);
    } catch (error) { showToast(error.message, true); }
  }

  async function submitForm(form) {
    const values = new FormData(form);
    const activeStoreId = storeId();
    if (form.id === "storeForm") {
      const existingId = form.dataset.id;
      if (existingId) {
        const current = state.data.entities.store[existingId];
        await commit([{ entityType: "store", entityId: existingId, storeId: existingId, payload: { name: String(values.get("name")).trim(), document: String(values.get("document") || "").trim(), phone: String(values.get("phone") || "").trim(), address: String(values.get("address") || "").trim(), currency: "BRL", lowStockDefault: Number(values.get("lowStockDefault") || 0) } }], "Configurações da loja atualizadas.");
      } else {
        const created = seedStore(String(values.get("name")).trim(), { document: values.get("document"), phone: values.get("phone"), address: values.get("address"), lowStockDefault: values.get("lowStockDefault") });
        state.data = await FinanceData.commit(created.specs);
        await FinanceData.setActiveStore(created.id);
        state.data = FinanceData.snapshot();
        render();
        showToast("Loja criada com uma conta e categorias iniciais.");
        setTimeout(() => FinanceDrive.syncNow({ userInitiated: false }).catch(() => {}), 400);
      }
      closeModal(); render(); return;
    }
    if (form.id === "productForm") {
      const existingId = form.dataset.id;
      const current = existingId ? state.data.entities.product[existingId] : null;
      const imageFile = values.get("image");
      let imageDataUrl = String(values.get("imageDataUrl") || "");
      if (imageFile?.size) imageDataUrl = await compressImage(imageFile);
      const productId = existingId || FinanceData.makeId();
      const initialStock = current ? 0 : Number(values.get("openingStock") || 0);
      const productFields = {
        name: String(values.get("name")).trim(), sku: String(values.get("sku") || "").trim(), unit: String(values.get("unit") || "un."),
        costPrice: Number(values.get("costPrice") || 0), salePrice: Number(values.get("salePrice") || 0), minStock: Number(values.get("minStock") || 0), imageDataUrl
      };
      const product = { ...(current || {}), ...productFields, id: productId, storeId: activeStoreId, openingStock: Number(current?.openingStock || 0), createdAt: current?.createdAt || new Date().toISOString() };
      const productPayload = current ? Object.fromEntries(Object.entries(productFields).filter(([key, value]) => value !== current[key])) : product;
      const specs = [{ entityType: "product", entityId: productId, storeId: activeStoreId, payload: productPayload }];
      if (!current && initialStock > 0) {
        const movementId = FinanceData.makeId();
        specs.push({ entityType: "stockMovement", entityId: movementId, storeId: activeStoreId, payload: { id: movementId, storeId: activeStoreId, productId, quantityDelta: initialStock, reason: "Estoque inicial", date: today(), kind: "opening" } });
      }
      await commit(specs, current ? "Produto atualizado." : "Produto adicionado ao estoque.");
      closeModal(); render(); return;
    }
    if (form.id === "accountForm") {
      const existingId = form.dataset.id;
      const current = existingId ? state.data.entities.account[existingId] : null;
      const id = existingId || FinanceData.makeId();
      const accountFields = { name: String(values.get("name")).trim(), institution: String(values.get("institution") || "").trim(), type: String(values.get("type")) };
      const account = { ...(current || {}), ...accountFields, id, storeId: activeStoreId, openingBalance: current ? Number(current.openingBalance || 0) : Number(values.get("openingBalance") || 0) };
      const accountPayload = current ? Object.fromEntries(Object.entries(accountFields).filter(([key, value]) => value !== current[key])) : account;
      await commit([{ entityType: "account", entityId: id, storeId: activeStoreId, payload: accountPayload }], current ? "Conta atualizada." : "Conta criada."); closeModal(); render(); return;
    }
    if (form.id === "transactionForm") {
      const amount = Number(values.get("amount"));
      if (!(amount > 0)) throw new Error("Informe um valor maior que zero.");
      const transaction = { id: FinanceData.makeId(), storeId: activeStoreId, accountId: String(values.get("accountId")), categoryId: String(values.get("categoryId") || ""), description: String(values.get("description")).trim(), amount, type: String(values.get("type")), date: String(values.get("date")), notes: String(values.get("notes") || "").trim() };
      await commit([{ entityType: "transaction", entityId: transaction.id, storeId: activeStoreId, payload: transaction }], "Movimentação salva."); closeModal(); render(); return;
    }
    if (form.id === "categoryForm") {
      const name = String(values.get("name")).trim();
      if (activeCategories().some(category => category.name.toLocaleLowerCase("pt-BR") === name.toLocaleLowerCase("pt-BR"))) throw new Error("Já existe uma categoria com esse nome.");
      const category = { id: FinanceData.makeId(), storeId: activeStoreId, name, isIncome: values.get("isIncome") === "true", color: String(values.get("color") || "#0d8b67") };
      await commit([{ entityType: "category", entityId: category.id, storeId: activeStoreId, payload: category }], "Categoria criada."); closeModal(); render(); return;
    }
    if (form.id === "budgetForm") {
      const categoryId = String(values.get("categoryId"));
      const month = String(values.get("month"));
      const existing = rows("budget").find(budget => budget.categoryId === categoryId && budget.month === month);
      const budget = { ...(existing || {}), id: existing?.id || FinanceData.makeId(), storeId: activeStoreId, categoryId, month, limitAmount: Number(values.get("limitAmount")) };
      await commit([{ entityType: "budget", entityId: budget.id, storeId: activeStoreId, payload: budget }], "Orçamento salvo."); closeModal(); render(); return;
    }
    if (form.id === "purchaseForm") {
      const lines = [...form.querySelectorAll(".purchase-line")].map(line => ({ productId: line.querySelector(".purchase-product").value, quantity: Number(line.querySelector(".purchase-quantity").value), unitCost: Number(line.querySelector(".purchase-cost").value) }));
      if (!lines.length || lines.some(line => !line.productId || !(line.quantity > 0) || !(line.unitCost >= 0))) throw new Error("Informe o produto, a quantidade e o custo de cada item.");
      const total = Math.round(lines.reduce((sum, line) => sum + line.quantity * line.unitCost, 0) * 100) / 100;
      const id = FinanceData.makeId();
      const purchase = { id, storeId: activeStoreId, supplier: String(values.get("supplier") || "").trim(), accountId: String(values.get("accountId")), date: String(values.get("date")), items: lines.map(line => ({ ...line, productName: state.data.entities.product[line.productId]?.name || "Produto" })), total, notes: String(values.get("notes") || "").trim() };
      const category = activeCategories().find(item => item.name.toLocaleLowerCase("pt-BR") === "compras" && !item.isIncome);
      const specs = [{ entityType: "purchase", entityId: id, storeId: activeStoreId, payload: purchase }];
      const lastCostByProduct = new Map();
      for (const line of lines) {
        const movementId = FinanceData.makeId();
        specs.push({ entityType: "stockMovement", entityId: movementId, storeId: activeStoreId, payload: { id: movementId, storeId: activeStoreId, productId: line.productId, quantityDelta: line.quantity, reason: `Compra ${purchase.supplier || "de estoque"}`, date: purchase.date, kind: "purchase", sourceId: id, unitCost: line.unitCost } });
        lastCostByProduct.set(line.productId, line.unitCost);
      }
      for (const [productId, unitCost] of lastCostByProduct) {
        const product = state.data.entities.product[productId];
        if (product && Number(product.costPrice) !== Number(unitCost)) specs.push({ entityType: "product", entityId: product.id, storeId: activeStoreId, payload: { costPrice: unitCost } });
      }
      const transaction = { id: FinanceData.makeId(), storeId: activeStoreId, accountId: purchase.accountId, categoryId: category?.id || "", description: `Compra de estoque${purchase.supplier ? ` · ${purchase.supplier}` : ""}`, amount: total, type: "Expense", date: purchase.date, notes: purchase.notes, originType: "purchase", originId: id };
      specs.push({ entityType: "transaction", entityId: transaction.id, storeId: activeStoreId, payload: transaction });
      await commit(specs, "Compra salva: estoque atualizado e valor descontado da conta."); closeModal(); render(); return;
    }
    if (form.id === "adjustForm") {
      const product = state.data.entities.product[String(values.get("productId"))];
      const amount = Number(values.get("quantity"));
      const delta = values.get("direction") === "out" ? -amount : amount;
      if (delta < 0 && FinanceData.stockOnHand(state.data, product.id) + delta < 0) throw new Error("Esse ajuste deixaria o estoque negativo.");
      const movement = { id: FinanceData.makeId(), storeId: activeStoreId, productId: product.id, quantityDelta: delta, reason: String(values.get("reason")).trim(), date: today(), kind: "adjustment" };
      await commit([{ entityType: "stockMovement", entityId: movement.id, storeId: activeStoreId, payload: movement }], "Ajuste de estoque registrado."); closeModal(); render(); return;
    }
    if (form.id === "saleForm") {
      const product = state.data.entities.product[String(values.get("productId"))];
      const amount = Number(values.get("quantity"));
      if (!(amount > 0) || amount > FinanceData.stockOnHand(state.data, product.id)) throw new Error("Quantidade inválida para o estoque disponível.");
      const price = Number(values.get("unitPrice"));
      if (!(price > 0)) throw new Error("Informe um preço de venda maior que zero.");
      const date = String(values.get("date"));
      const saleId = FinanceData.makeId();
      const movement = { id: FinanceData.makeId(), storeId: activeStoreId, productId: product.id, quantityDelta: -amount, reason: "Venda", date, kind: "sale", sourceId: saleId };
      const transaction = { id: FinanceData.makeId(), storeId: activeStoreId, accountId: String(values.get("accountId")), categoryId: activeCategories().find(category => category.name.toLocaleLowerCase("pt-BR") === "vendas")?.id || "", description: `Venda · ${product.name}`, amount: amount * price, type: "Income", date, notes: `${quantity(amount)} ${product.unit || "un."} · ${money(price)} por unidade`, originType: "sale", originId: saleId };
      await commit([{ entityType: "stockMovement", entityId: movement.id, storeId: activeStoreId, payload: movement }, { entityType: "transaction", entityId: transaction.id, storeId: activeStoreId, payload: transaction }], "Venda registrada: estoque e caixa atualizados."); closeModal(); render(); return;
    }
    if (form.id === "googleConfigForm") {
      FinanceDrive.saveConfig({ googleClientId: values.get("googleClientId"), googleApiKey: values.get("googleApiKey"), googleProjectNumber: values.get("googleProjectNumber") });
      render(); showToast("Configuração Google salva neste dispositivo."); return;
    }
  }

  async function act(action, id = "") {
    if (action === "add-store") return openStoreForm();
    if (action === "edit-store") return openStoreForm(state.data.entities.store[id]);
    if (action === "activate-store") { await FinanceData.setActiveStore(id); await refreshFromStorage(); state.view = "dashboard"; render(); return; }
    if (action === "delete-store") {
      if (visibleStores().length <= 1) return showToast("Mantenha pelo menos uma loja cadastrada.", true);
      if (!confirm("Remover esta loja da lista? O histórico continuará no Drive e nos backups.")) return;
      const store = state.data.entities.store[id];
      await commit([{ entityType: "store", entityId: id, storeId: id, action: "delete", payload: store }], "Loja removida da lista.");
      if (id === storeId()) await FinanceData.setActiveStore(visibleStores()[0]?.id || "");
      await refreshFromStorage(); return;
    }
    if (action === "add-product") return openProductForm();
    if (action === "edit-product") return openProductForm(state.data.entities.product[id]);
    if (action === "clear-product-image") {
      const fileInput = document.getElementById("productImage");
      const hiddenInput = document.querySelector('#productForm input[name="imageDataUrl"]');
      const preview = document.getElementById("productImagePreview");
      if (fileInput) fileInput.value = "";
      if (hiddenInput) hiddenInput.value = "";
      if (preview) preview.removeAttribute("src");
      return;
    }
    if (action === "delete-product") {
      const product = state.data.entities.product[id];
      if (!product || !confirm(`Remover “${product.name}” do catálogo? As compras e movimentações históricas serão preservadas.`)) return;
      await commit([{ entityType: "product", entityId: id, storeId: storeId(), action: "delete", payload: product }], "Produto removido do catálogo."); return;
    }
    if (action === "adjust-stock") return openAdjustForm();
    if (action === "sell-product") return openSaleForm(state.data.entities.product[id]);
    if (action === "add-account") return openAccountForm();
    if (action === "edit-account") return openAccountForm(state.data.entities.account[id]);
    if (action === "delete-account") {
      if (rows("transaction").some(tx => tx.accountId === id)) return showToast("Esta conta possui movimentações. Preserve o histórico ou transfira os lançamentos antes de remover.", true);
      if (!confirm("Remover esta conta da loja?")) return;
      const account = state.data.entities.account[id];
      await commit([{ entityType: "account", entityId: id, storeId: storeId(), action: "delete", payload: account }], "Conta removida."); return;
    }
    if (action === "add-transaction") return openTransactionForm();
    if (action === "delete-transaction") {
      const transaction = state.data.entities.transaction[id];
      if (!transaction || transaction.originId) return showToast("Movimentações de compras e vendas são corrigidas pelo registro original.", true);
      if (!confirm("Excluir esta movimentação? O saldo da conta será recalculado.")) return;
      await commit([{ entityType: "transaction", entityId: id, storeId: storeId(), action: "delete", payload: transaction }], "Movimentação excluída."); return;
    }
    if (action === "add-category") return openCategoryForm();
    if (action === "manage-categories") { state.view = "settings"; render(); document.getElementById("categoryManager")?.scrollIntoView({ behavior: "smooth" }); return; }
    if (action === "delete-category") {
      if (rows("transaction").some(tx => tx.categoryId === id) || rows("budget").some(budget => budget.categoryId === id)) return showToast("Esta categoria está ligada a movimentações ou orçamentos e não pode ser removida.", true);
      const category = state.data.entities.category[id];
      if (!category || !confirm(`Remover a categoria “${category.name}”?`)) return;
      await commit([{ entityType: "category", entityId: id, storeId: storeId(), action: "delete", payload: category }], "Categoria removida."); return;
    }
    if (action === "add-budget") return openBudgetForm();
    if (action === "delete-budget") {
      const budget = state.data.entities.budget[id];
      if (!budget || !confirm("Remover este limite mensal?")) return;
      await commit([{ entityType: "budget", entityId: id, storeId: storeId(), action: "delete", payload: budget }], "Limite removido."); return;
    }
    if (action === "new-purchase") return openPurchaseForm();
    if (action === "connect-drive") return connectDrive();
    if (action === "create-drive-folder") {
      try { const folder = await FinanceDrive.createFolder(); state.data = FinanceData.snapshot(); render(); showToast(`Pasta “${folder.name}” criada. Compartilhe-a com sua equipe no Google Drive.`); }
      catch (error) { showToast(error.message, true); }
      return;
    }
    if (action === "choose-drive-folder") {
      try { const folder = await FinanceDrive.chooseFolder(); state.data = FinanceData.snapshot(); render(); if (folder) showToast(`Pasta “${folder.name}” vinculada.`); }
      catch (error) { showToast(error.message, true); }
      return;
    }
    if (action === "import-drive") return importDrive();
    if (action === "open-drive-folder") {
      const folderId = state.data.drive.folderId;
      if (folderId) window.open(`https://drive.google.com/drive/folders/${encodeURIComponent(folderId)}`, "_blank", "noopener,noreferrer");
      return;
    }
    if (action === "export-backup") return exportBackup();
    if (action === "import-backup") return document.getElementById("backupFile").click();
    if (action === "install-app") return FinanceFlowInstaller.install();
    if (action === "check-app-updates") return FinanceFlowInstaller.checkForUpdates();
    if (action === "download-app-update") return FinanceFlowInstaller.downloadUpdate();
    if (action === "apply-app-update") return FinanceFlowInstaller.applyUpdate();
  }

  async function updateBackupFile(file) {
    try {
      const text = await file.text();
      const backup = JSON.parse(text);
      state.data = await FinanceData.importBackup(backup);
      if (!currentStore() && visibleStores().length) await FinanceData.setActiveStore(visibleStores()[0].id);
      state.data = FinanceData.snapshot();
      render();
      showToast("Backup importado e mesclado com os dados deste dispositivo.");
      setTimeout(() => FinanceDrive.syncNow({ userInitiated: false }).catch(() => {}), 400);
    } catch (error) { showToast(error.message || "Não foi possível importar este backup.", true); }
  }

  function setTheme(theme) {
    localStorage.setItem("financeflow.theme", theme);
    applyTheme();
    if (state.view === "settings") render();
  }

  function applyTheme() {
    const preference = localStorage.getItem("financeflow.theme") || "system";
    const dark = preference === "dark" || (preference === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    document.querySelector('meta[name="theme-color"]').content = dark ? "#111916" : "#f4f7f6";
  }

  document.addEventListener("click", event => {
    const viewButton = event.target.closest("[data-view]");
    if (viewButton) {
      state.view = viewButton.dataset.view;
      render();
      document.getElementById("viewRoot").focus({ preventScroll: true });
      return;
    }
    if (event.target.closest("[data-close-modal]")) { closeModal(); return; }
    const month = event.target.closest("[data-month]");
    if (month) { state.month.setMonth(state.month.getMonth() + Number(month.dataset.month)); render(); return; }
    const lineAdd = event.target.closest("[data-add-line]");
    if (lineAdd) { document.getElementById("purchaseLines").insertAdjacentHTML("beforeend", purchaseLine()); updatePurchaseTotal(); return; }
    const lineRemove = event.target.closest("[data-remove-line]");
    if (lineRemove) { const lines = document.querySelectorAll(".purchase-line"); if (lines.length > 1) lineRemove.closest(".purchase-line").remove(); updatePurchaseTotal(); return; }
    const action = event.target.closest("[data-action]");
    if (action) { act(action.dataset.action, action.dataset.id || "").catch(error => showToast(error.message, true)); return; }
  });

  document.addEventListener("input", event => {
    if (event.target.id === "productSearch") { state.search = event.target.value; const position = event.target.selectionStart; render(); const input = document.getElementById("productSearch"); input?.focus(); input?.setSelectionRange(position, position); }
    if (event.target.matches(".purchase-quantity,.purchase-cost")) updatePurchaseTotal();
  });

  document.addEventListener("change", event => {
    if (event.target.id === "storeSelect") { FinanceData.setActiveStore(event.target.value).then(refreshFromStorage).catch(error => showToast(error.message, true)); return; }
    if (event.target.matches(".purchase-product")) {
      const selected = event.target.selectedOptions[0];
      const cost = event.target.closest(".purchase-line").querySelector(".purchase-cost");
      if (selected?.dataset.cost) cost.value = Number(selected.dataset.cost).toFixed(2);
      updatePurchaseTotal();
    }
    if (event.target.id === "financeFilter") { state.financeFilter = event.target.value; render(); }
    if (event.target.id === "themeSelect") setTheme(event.target.value);
    if (event.target.id === "productImage" && event.target.files?.[0]) {
      const url = URL.createObjectURL(event.target.files[0]);
      document.getElementById("productImagePreview").src = url;
    }
    if (event.target.id === "backupFile" && event.target.files?.[0]) updateBackupFile(event.target.files[0]);
  });

  document.addEventListener("submit", event => {
    if (["storeForm", "productForm", "accountForm", "transactionForm", "categoryForm", "budgetForm", "purchaseForm", "adjustForm", "saleForm", "googleConfigForm"].includes(event.target.id)) {
      event.preventDefault();
      submitForm(event.target).catch(error => showToast(error.message || "Não foi possível salvar as alterações.", true));
    }
  });

  document.getElementById("syncNow").addEventListener("click", async () => {
    try {
      await FinanceDrive.syncNow({ userInitiated: true, full: true });
      await refreshFromStorage();
      showToast("Dados atualizados com o Google Drive.");
    } catch (error) { showToast(error.message, true); }
  });
  document.getElementById("addStoreTop").addEventListener("click", () => openStoreForm());
  document.getElementById("openSettings").addEventListener("click", () => { state.view = "settings"; render(); });
  document.getElementById("themeToggle").addEventListener("click", () => {
    const current = localStorage.getItem("financeflow.theme") || "system";
    setTheme(current === "system" ? "dark" : current === "dark" ? "light" : "system");
  });

  window.addEventListener("financeflow:data", async () => { await refreshFromStorage(); });
  window.addEventListener("financeflow:syncstatus", event => setSyncStatus(event.detail || {}));
  window.addEventListener("financeflow:folder", async () => { await refreshFromStorage(); });
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
    if ((localStorage.getItem("financeflow.theme") || "system") === "system") applyTheme();
  });

  async function boot() {
    applyTheme();
    try {
      state.data = await FinanceData.init();
      render();
      if (state.data.drive.folderId) setSyncStatus({ state: "pending", message: "Drive vinculado · reconecte para atualizar" });
    } catch (error) {
      document.getElementById("viewRoot").innerHTML = `<article class="panel"><h2>Não foi possível abrir os dados deste dispositivo</h2><p class="muted">${esc(error.message)}</p></article>`;
    }
  }

  boot();
})();
