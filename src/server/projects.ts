import { strToU8, zipSync } from 'fflate';
import { HTTPException } from 'hono/http-exception';
import type { Build, ProjectDetail, ProjectSummary } from '../domain/api';
import { normalize, slug, uid } from '../domain/text';
import { imageUrls } from '../projects/images';
import { readProject, setStatus, STATUSES, type ProjectFile } from '../projects/markdown';
import { compareProject, isReady, totals, type Choice, type Choices, type LineResult } from '../projects/match';
import type { Row } from './db';
import type { Images } from './images';
import { bad } from './read';
import { conflict, type Stock } from './stock';

export type ImportAction = { kind: 'atualizar'; id: string } | { kind: 'separado' };

const quoted = (lines: LineResult[]) => lines.slice(0, 3).map((l) => `“${l.text}”`).join(', ') + (lines.length > 3 ? ` e mais ${lines.length - 3}` : '');

export class Projects {
  private readonly files = new Map<string, ProjectFile>();
  private summaries: { key: string; list: ProjectSummary[] } | null = null;
  /** Cópias de imagens em andamento; os testes esperam por elas. */
  background: Promise<unknown> = Promise.resolve();

  constructor(private readonly stock: Stock, private readonly images: Images) {}

  private get db() {
    return this.stock.db;
  }

  private rows(): Row[] {
    return this.db.all('SELECT * FROM projects WHERE deleted_at IS NULL ORDER BY updated_at DESC, rowid DESC');
  }

  private find(id: string): Row {
    const row = this.db.get('SELECT * FROM projects WHERE id = ? AND deleted_at IS NULL', id);
    if (!row) throw new HTTPException(404, { message: 'Este projeto não existe mais. Ele pode ter sido excluído em outro aparelho.' });
    return row;
  }

  private read(markdown: string): ProjectFile {
    let file = this.files.get(markdown);
    if (!file) {
      if (this.files.size > 500) this.files.clear();
      this.files.set(markdown, (file = readProject(markdown)));
    }
    return file;
  }

  private choices(id: string): Choices {
    const choices: Choices = new Map();
    for (const r of this.db.all('SELECT line, component_id FROM project_links WHERE project_id = ? ORDER BY position', id)) {
      const line = r.line as string;
      if (r.component_id === null) choices.set(line, { ignore: true });
      else {
        const old = choices.get(line);
        choices.set(line, { ignore: false, components: [...(old && !old.ignore ? old.components : []), r.component_id as string] });
      }
    }
    return choices;
  }

  private compare(row: Row, units: number): LineResult[] {
    return compareProject(this.read(row.markdown as string).materials, this.stock.items(), this.choices(row.id as string), units);
  }

  private summary(row: Row, lines: LineResult[]): ProjectSummary {
    const counts: ProjectSummary['counts'] = { tem: 0, parcial: 0, falta: 0, confirmar: 0, ignorada: 0 };
    lines.forEach((l) => counts[l.status]++);
    return {
      id: row.id as string,
      title: row.title as string,
      status: row.status as string,
      difficulty: this.read(row.markdown as string).difficulty,
      tags: JSON.parse(row.tags as string) as string[],
      updatedAt: row.updated_at as string,
      counts,
      ready: isReady(lines),
      uses: [...new Set(lines.flatMap((l) => l.serves))],
      materials: lines.map((l) => l.text),
    };
  }

  /** Comparar tudo custa mais que as outras consultas, então o resultado vale até algo mudar. */
  list(): ProjectSummary[] {
    const key = `${this.stock.meta('catalogId')}-${this.stock.rev()}`;
    if (this.summaries?.key !== key) this.summaries = { key, list: this.rows().map((r) => this.summary(r, this.compare(r, 1))) };
    return this.summaries.list;
  }

  detail(id: string, units: number): ProjectDetail {
    const row = this.find(id);
    const markdown = row.markdown as string;
    const lines = this.compare(row, units);
    const { materials: _, ...summary } = this.summary(row, lines);
    return {
      ...summary,
      version: row.version as number,
      markdown,
      createdAt: row.created_at as string,
      units,
      hasMaterials: this.read(markdown).hasMaterials,
      lines,
      builds: this.db
        .all('SELECT id, units, at, undone_at AS undoneAt FROM builds WHERE project_id = ? ORDER BY id DESC', id)
        .map((b) => ({ ...b }) as unknown as Build),
      images: Object.fromEntries(imageUrls(markdown).map((url) => [url, this.images.state(url)])),
    };
  }

  private write(id: string, markdown: string, file: ProjectFile): void {
    this.db.run(
      `INSERT INTO projects (id, title, status, tags, markdown, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (id) DO UPDATE SET title = excluded.title, status = excluded.status, tags = excluded.tags, markdown = excluded.markdown,
         updated_at = excluded.updated_at, version = projects.version + 1`,
      id, file.title, file.status, JSON.stringify(file.tags), markdown, ...Array<string>(2).fill(new Date().toISOString()),
    );
  }

  /** O texto é guardado como veio. Título repetido exige uma decisão, como nas peças. */
  add(markdown: string, name: string, action?: ImportAction): string {
    const id = this.db.transaction(() => {
      const file = readProject(markdown, name);
      const key = normalize(file.title);
      const same = this.rows().some((r) => normalize(r.title as string) === key);
      if (same && !action) throw conflict(`Já existe um projeto com o título “${file.title}”. Escolha entre atualizar e criar outro.`);
      const target = action?.kind === 'atualizar' ? (this.find(action.id).id as string) : uid();
      this.write(target, markdown, file);
      const lines = new Set(file.materials.map((m) => m.key));
      for (const line of this.choices(target).keys()) {
        if (!lines.has(line)) this.db.run('DELETE FROM project_links WHERE project_id = ? AND line = ?', target, line);
      }
      this.stock.bump();
      return target;
    });
    this.copyImages(markdown);
    return id;
  }

  /** Baixa as imagens sem prender o pedido. A tela percebe o fim pela mudança da revisão. */
  copyImages(markdown: string): void {
    const missing = imageUrls(markdown).filter((url) => !('local' in this.images.state(url)));
    if (!missing.length) return;
    this.background = this.images.fetch(missing).then(() => this.stock.bump()).catch((e: unknown) => console.error('As imagens não foram copiadas:', e));
  }

  retryImages(id: string): void {
    this.copyImages(this.find(id).markdown as string);
  }

  setStatus(id: string, status: string, version: number): void {
    if (!STATUSES.includes(status)) throw bad('Situação desconhecida');
    this.db.transaction(() => {
      const row = this.find(id);
      if (row.version !== version) throw conflict('Este projeto foi alterado em outro aparelho. Confira os dados atuais e tente de novo.');
      const markdown = setStatus(row.markdown as string, status);
      this.write(id, markdown, { ...readProject(markdown), title: row.title as string });
      this.stock.bump();
    });
  }

  /** `null` volta à comparação automática. */
  choose(id: string, line: string, choice: Choice | null): void {
    this.db.transaction(() => {
      const row = this.find(id);
      if (!this.read(row.markdown as string).materials.some((m) => m.key === line)) throw conflict('A lista de materiais mudou. Confira de novo.');
      this.db.run('DELETE FROM project_links WHERE project_id = ? AND line = ?', id, line);
      const targets = !choice ? [] : choice.ignore ? [null] : [...new Set(choice.components)].map((c) => this.stock.find(c).id);
      targets.forEach((c, i) => this.db.run('INSERT INTO project_links (project_id, line, component_id, position) VALUES (?, ?, ?, ?)', id, line, c, i));
      this.stock.bump();
    });
  }

  /** Desconta tudo ou nada. `expected` é o que a tela mostrou: se o estoque mudou desde então, nada é gravado. */
  build(id: string, units: number, expected: { id: string; amount: number }[]): number {
    return this.db.transaction(() => {
      const row = this.find(id);
      const lines = this.compare(row, units);
      if (!isReady(lines)) {
        const missing = lines.filter((l) => l.status === 'falta' || l.status === 'parcial');
        const doubtful = lines.filter((l) => l.status === 'confirmar');
        throw conflict(
          missing.length ? `Falta peça para ${quoted(missing)}. Nada foi descontado.`
            : doubtful.length ? `Confirme antes ${quoted(doubtful)}. Nada foi descontado.`
              : 'Nenhuma linha deste projeto usa peças do estoque.');
      }
      const plan = totals(lines);
      const key = (list: { id: string; amount: number }[]) => list.map((p) => `${p.id}:${p.amount}`).sort().join();
      if (key(plan) !== key(expected)) throw conflict('O estoque mudou em outro aparelho. Confira o que será descontado e confirme de novo.');
      const build = this.db.get('INSERT INTO builds (project_id, title, units, at) VALUES (?, ?, ?, ?) RETURNING id', id, row.title!, units, new Date().toISOString())!.id as number;
      plan.forEach((p) => this.stock.take(p.id, p.amount, build));
      this.stock.bump();
      return build;
    });
  }

  undo(build: number): void {
    this.db.transaction(() => {
      const row = this.db.get('SELECT * FROM builds WHERE id = ?', build);
      if (!row) throw new HTTPException(404, { message: 'Esta montagem não existe.' });
      if (row.undone_at !== null) throw conflict('Esta montagem já foi desfeita.');
      for (const m of this.db.all("SELECT * FROM movements WHERE build_id = ? AND reason = 'montagem' ORDER BY id", build)) {
        this.stock.giveBack(m.component_id as string, m.label as string, (m.before as number) - (m.after as number), build);
      }
      this.db.run('UPDATE builds SET undone_at = ? WHERE id = ?', new Date().toISOString(), build);
      this.stock.bump();
    });
  }

  delete(id: string): void {
    this.db.transaction(() => {
      this.find(id);
      this.db.run('UPDATE projects SET deleted_at = ?, version = version + 1 WHERE id = ?', new Date().toISOString(), id);
      this.stock.bump();
    });
  }

  restore(id: string): void {
    this.db.transaction(() => {
      if (this.db.run('UPDATE projects SET deleted_at = NULL, version = version + 1 WHERE id = ? AND deleted_at IS NOT NULL', id)) this.stock.bump();
    });
  }

  search(words: string[]): { id: string; title: string }[] {
    return this.rows()
      .filter((r) => {
        const file = this.read(r.markdown as string);
        const text = normalize([r.title, ...file.tags, ...file.materials.map((m) => m.text)].join(' '));
        return words.every((w) => text.includes(w));
      })
      .map((r) => ({ id: r.id as string, title: r.title as string }));
  }

  /** Todos os arquivos originais em um ZIP. */
  export(): Uint8Array {
    const files: Record<string, Uint8Array> = {};
    for (const r of this.rows()) {
      const base = slug(r.title as string) || 'projeto';
      let name = base;
      for (let n = 2; `${name}.md` in files; n++) name = `${base}-${n}`;
      files[`${name}.md`] = strToU8(r.markdown as string);
    }
    return zipSync(files);
  }

  /** Depois de 30 dias da exclusão, o projeto e as imagens que só ele usava saem de vez. */
  purge(now = Date.now()): void {
    const limit = new Date(now - 30 * 864e5).toISOString();
    const old = this.db.all('SELECT markdown FROM projects WHERE deleted_at < ?', limit);
    if (!old.length) return;
    this.db.run('DELETE FROM projects WHERE deleted_at < ?', limit);
    const used = new Set(this.db.all('SELECT markdown FROM projects').flatMap((r) => imageUrls(r.markdown as string)));
    this.images.remove(old.flatMap((r) => imageUrls(r.markdown as string)).filter((url) => !used.has(url)));
  }
}
