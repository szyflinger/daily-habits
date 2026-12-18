const { Plugin, ItemView, TFile, Notice, normalizePath, moment } = require("obsidian");

const VIEW_TYPE = "daily-habits-view";

const TEETH = { key: "dentes", label: "Dentes", icon: "🦷", max: 3 };
const BUTTONS = [
  {
    label: "Dor",
    icon: "🤕",
    uri: "obsidian://adv-uri?vault=Sync&commandid=quickadd%3Achoice%3A0b457e49-ae4e-4bdb-a30e-e24a90dc6410",
  },
];
const TOGGLES = [
  { key: "exercício", label: "Exercício", icon: "🏋️" },
  { key: "refeição", label: "Refeição", icon: "🍔" },
  { key: "cerveja", label: "Cerveja", icon: "🍺" },
  { key: "meditei", label: "Meditei", icon: "🧘" },
  { key: "journal", label: "Journal", icon: "📖" },
  { key: "x", label: "X", icon: "❌" },
  { key: "m", label: "M", icon: "Ⓜ️" },
  { key: "dm", label: "DM", icon: "🥱" },
];

class HabitsView extends ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.plugin = plugin;
  }
  getViewType() { return VIEW_TYPE; }
  getDisplayText() { return "Hábitos do dia"; }
  getIcon() { return "check-square"; }

  async onOpen() {
    this.contentEl.addClass("daily-habits");
    this.registerEvent(this.app.metadataCache.on("changed", (f) => {
      if (f.path === this.plugin.todayPath()) this.render();
    }));
    this.registerEvent(this.app.vault.on("create", (f) => {
      if (f.path === this.plugin.todayPath()) this.render();
    }));
    this.registerInterval(window.setInterval(() => {
      if (this.shown !== this.plugin.todayPath()) this.render();
    }, 30000));
    this.render();
  }

  fm() {
    const f = this.plugin.todayFile();
    if (!f) return {};
    return this.app.metadataCache.getFileCache(f)?.frontmatter ?? {};
  }

  async set(key, value) {
    const file = await this.plugin.ensureToday();
    await this.app.fileManager.processFrontMatter(file, (fm) => { fm[key] = value; });
    this.render();
  }

  render() {
    const el = this.contentEl;
    el.empty();
    this.shown = this.plugin.todayPath();
    const fm = this.fm();
    const marked = TOGGLES.filter((t) => fm[t.key] === true).length;

    const head = el.createDiv({ cls: "dh-head" });
    const titles = head.createDiv({ cls: "dh-titles" });
    const day = moment();
    titles.createDiv({ cls: "dh-day", text: day.format("dddd") });
    titles.createDiv({ cls: "dh-date", text: day.format("D [de] MMMM") });
    const open = head.createEl("button", { cls: "dh-open", text: "Abrir nota" });
    open.onclick = () => this.plugin.openToday();

    const val = Math.min(TEETH.max, Math.max(0, Number(fm[TEETH.key]) || 0));
    const card = el.createDiv({ cls: "dh-card" });
    const top = card.createDiv({ cls: "dh-card-top" });
    top.createSpan({ cls: "dh-card-label", text: TEETH.label });
    top.createSpan({ cls: "dh-card-count", text: `${val}/${TEETH.max}` });
    const row = card.createDiv({ cls: "dh-teeth" });
    for (let i = 1; i <= TEETH.max; i++) {
      const t = row.createDiv({ cls: "dh-tooth" + (i <= val ? " is-on" : ""), text: TEETH.icon });
      t.onclick = () => this.set(TEETH.key, i === val ? i - 1 : i);
    }

    el.createDiv({ cls: "dh-section", text: marked ? `${marked} marcados` : "Nada marcado ainda" });
    const grid = el.createDiv({ cls: "dh-grid" });
    for (const t of TOGGLES) {
      const on = fm[t.key] === true;
      const tile = grid.createDiv({ cls: "dh-tile" + (on ? " is-on" : "") });
      tile.createSpan({ cls: "dh-icon", text: t.icon });
      tile.createSpan({ cls: "dh-tile-label", text: t.label });
      tile.onclick = () => this.set(t.key, !on);
    }

    for (const b of BUTTONS) {
      const tile = el.createDiv({ cls: "dh-action" });
      tile.createSpan({ cls: "dh-icon", text: b.icon });
      tile.createSpan({ cls: "dh-tile-label", text: `Registrar ${b.label.toLowerCase()}` });
      tile.onclick = () => window.open(b.uri);
    }
  }
}

const slug = (k) => k.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

module.exports = class DailyHabitsPlugin extends Plugin {
  async onload() {
    // Comandos de 1 toque (usados pelo widget via Advanced URI): agem na nota de hoje, aberta ou não
    for (const t of TOGGLES) {
      this.addCommand({
        id: "toggle-" + slug(t.key),
        name: "Alternar " + t.label,
        callback: async () => {
          const f = await this.ensureToday();
          let on = false;
          await this.app.fileManager.processFrontMatter(f, (fm) => { on = !(fm[t.key] === true); fm[t.key] = on; });
          new Notice(`${t.label}: ${on ? "sim" : "não"}`);
        },
      });
    }
    for (const [id, name, d] of [["dentes-mais", "Dentes +1", 1], ["dentes-menos", "Dentes −1", -1]]) {
      this.addCommand({
        id, name,
        callback: async () => {
          const f = await this.ensureToday();
          let v = 0;
          await this.app.fileManager.processFrontMatter(f, (fm) => {
            v = Math.min(TEETH.max, Math.max(0, (Number(fm[TEETH.key]) || 0) + d));
            fm[TEETH.key] = v;
          });
          new Notice(`Dentes: ${v}/${TEETH.max}`);
        },
      });
    }

    this.registerView(VIEW_TYPE, (leaf) => new HabitsView(leaf, this));
    this.addRibbonIcon("check-square", "Hábitos do dia", () => this.activate());
    this.addCommand({ id: "open-panel", name: "Abrir painel de hábitos", callback: () => this.activate() });
    this.addCommand({ id: "open-today", name: "Abrir nota diária de hoje com painel", callback: async () => { await this.activate(); await this.openToday(); } });
  }

  async activate() {
    let leaf = this.app.workspace.getLeavesOfType(VIEW_TYPE)[0];
    if (!leaf) {
      leaf = this.app.workspace.getRightLeaf(false);
      await leaf.setViewState({ type: VIEW_TYPE, active: true });
    }
    this.app.workspace.revealLeaf(leaf);
  }

  todayPath() {
    const opts = this.app.internalPlugins?.getPluginById?.("daily-notes")?.instance?.options ?? {};
    const format = opts.format || "YYYY-MM-DD";
    const folder = opts.folder || "";
    return normalizePath(`${folder}/${moment().format(format)}.md`);
  }

  todayFile() {
    const f = this.app.vault.getAbstractFileByPath(this.todayPath());
    return f instanceof TFile ? f : null;
  }

  async ensureToday() {
    const existing = this.todayFile();
    if (existing) return existing;
    const opts = this.app.internalPlugins?.getPluginById?.("daily-notes")?.instance?.options ?? {};
    const path = this.todayPath();
    const dir = path.split("/").slice(0, -1);
    let acc = "";
    for (const part of dir) {
      acc = acc ? `${acc}/${part}` : part;
      if (!this.app.vault.getAbstractFileByPath(acc)) await this.app.vault.createFolder(acc);
    }
    let content = "";
    if (opts.template) {
      const tf = this.app.vault.getAbstractFileByPath(normalizePath(opts.template + (opts.template.endsWith(".md") ? "" : ".md")));
      if (tf instanceof TFile) content = await this.app.vault.read(tf);
    }
    const file = await this.app.vault.create(path, content);
    new Notice("Nota diária criada");
    return file;
  }

  async openToday() {
    const file = await this.ensureToday();
    await this.app.workspace.getLeaf(false).openFile(file);
  }

  onunload() { this.app.workspace.detachLeavesOfType(VIEW_TYPE); }
};
