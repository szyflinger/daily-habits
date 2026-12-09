const { Plugin, ItemView, TFile, Notice, normalizePath, moment } = require("obsidian");

const VIEW_TYPE = "daily-habits-view";

const COUNTERS = [{ key: "dentes", label: "Dentes", max: 3 }];
const TOGGLES = [
  { key: "exercício", label: "Exercício" },
  { key: "refeição", label: "Refeição" },
  { key: "cerveja", label: "Cerveja" },
  { key: "meditei", label: "Meditei" },
  { key: "journal", label: "Journal" },
  { key: "x", label: "X" },
  { key: "m", label: "M" },
  { key: "dor", label: "Dor" },
  { key: "dm", label: "DM" },
];

class HabitsView extends ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.plugin = plugin;
    this.file = null;
  }
  getViewType() { return VIEW_TYPE; }
  getDisplayText() { return "Hábitos do dia"; }
  getIcon() { return "check-square"; }

  async onOpen() {
    this.contentEl.addClass("daily-habits");
    this.registerEvent(this.app.workspace.on("active-leaf-change", () => this.follow()));
    this.registerEvent(this.app.metadataCache.on("changed", (f) => {
      if (this.file && f.path === this.file.path) this.render();
    }));
    this.follow();
  }

  follow() {
    const f = this.app.workspace.getActiveFile();
    if (f instanceof TFile && f.extension === "md") {
      this.file = f;
      this.render();
    } else if (!this.file) {
      this.render();
    }
  }

  fm() {
    if (!this.file) return {};
    return this.app.metadataCache.getFileCache(this.file)?.frontmatter ?? {};
  }

  async set(key, value) {
    if (!this.file) return;
    await this.app.fileManager.processFrontMatter(this.file, (fm) => { fm[key] = value; });
  }

  render() {
    const el = this.contentEl;
    el.empty();
    const head = el.createDiv({ cls: "dh-head" });
    head.createEl("div", { cls: "dh-title", text: this.file ? this.file.basename : "Sem nota ativa" });
    const btn = head.createEl("button", { text: "Hoje" });
    btn.onclick = () => this.plugin.openToday();

    if (!this.file) return;
    const fm = this.fm();

    for (const c of COUNTERS) {
      const val = Math.min(c.max, Math.max(0, Number(fm[c.key]) || 0));
      const row = el.createDiv({ cls: "dh-row" });
      row.createSpan({ cls: "dh-label", text: c.label });
      const ctl = row.createDiv({ cls: "dh-counter" });
      const minus = ctl.createEl("button", { text: "−" });
      ctl.createSpan({ cls: "dh-value", text: `${val}/${c.max}` });
      const plus = ctl.createEl("button", { text: "+" });
      minus.disabled = val <= 0;
      plus.disabled = val >= c.max;
      minus.onclick = () => this.set(c.key, Math.max(0, val - 1));
      plus.onclick = () => this.set(c.key, Math.min(c.max, val + 1));
    }

    for (const t of TOGGLES) {
      const on = fm[t.key] === true;
      const row = el.createDiv({ cls: "dh-row" });
      row.createSpan({ cls: "dh-label", text: t.label });
      const box = row.createDiv({ cls: "checkbox-container" + (on ? " is-enabled" : "") });
      box.onclick = () => this.set(t.key, !on);
    }
  }
}

module.exports = class DailyHabitsPlugin extends Plugin {
  async onload() {
    this.registerView(VIEW_TYPE, (leaf) => new HabitsView(leaf, this));
    this.addRibbonIcon("check-square", "Hábitos do dia", () => this.activate());
    this.addCommand({ id: "open-panel", name: "Abrir painel de hábitos", callback: () => this.activate() });
    this.addCommand({ id: "open-today", name: "Abrir nota diária de hoje com painel", callback: async () => { await this.openToday(); await this.activate(); } });
  }

  async activate() {
    let leaf = this.app.workspace.getLeavesOfType(VIEW_TYPE)[0];
    if (!leaf) {
      leaf = this.app.workspace.getRightLeaf(false);
      await leaf.setViewState({ type: VIEW_TYPE, active: true });
    }
    this.app.workspace.revealLeaf(leaf);
  }

  async openToday() {
    const opts = this.app.internalPlugins?.getPluginById?.("daily-notes")?.instance?.options ?? {};
    const format = opts.format || "YYYY-MM-DD";
    const folder = opts.folder || "";
    const path = normalizePath(`${folder}/${moment().format(format)}.md`);
    let file = this.app.vault.getAbstractFileByPath(path);
    if (!file) {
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
      file = await this.app.vault.create(path, content);
      new Notice("Nota diária criada");
    }
    await this.app.workspace.getLeaf(false).openFile(file);
  }

  onunload() { this.app.workspace.detachLeavesOfType(VIEW_TYPE); }
};
