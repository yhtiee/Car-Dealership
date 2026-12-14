/**
 * Small, dependency-free Markdown parser for blog posts.
 *
 * Supports the subset our editor writes: ## / ### headings, paragraphs, **bold**,
 * *italic*, `code`, [links](url), ![images](url "caption"), - and 1. lists,
 * > blockquotes and --- rules. It produces a plain AST that `render.tsx` turns
 * into React elements, so raw HTML in a post is never injected into the page.
 */

export type Inline =
	| { type: "text"; value: string }
	| { type: "strong"; children: Inline[] }
	| { type: "em"; children: Inline[] }
	| { type: "code"; value: string }
	| { type: "link"; href: string; children: Inline[] }
	| { type: "image"; src: string; alt: string; title?: string };

export type Block =
	| { type: "heading"; level: 2 | 3 | 4; id: string; children: Inline[] }
	| { type: "paragraph"; children: Inline[] }
	| { type: "list"; ordered: boolean; start: number; items: Inline[][] }
	| { type: "blockquote"; paragraphs: Inline[][] }
	| { type: "image"; src: string; alt: string; title?: string }
	| { type: "hr" };

/* ---------------------------------- URLs ---------------------------------- */

/**
 * Only http(s), mailto, tel and same-site paths are allowed as link targets.
 * Anything else (javascript:, data:, vbscript:, protocol-relative //host) is dropped.
 */
export function safeHref(raw: string): string | null {
	const href = raw.trim();
	if (!href) return null;
	if (href.startsWith("/") && !href.startsWith("//")) return href;
	if (href.startsWith("#")) return href;
	if (/^(https?:|mailto:|tel:)/i.test(href)) {
		return hasControlOrSpace(href) ? null : href;
	}
	return null;
}

function hasControlOrSpace(s: string): boolean {
	for (let i = 0; i < s.length; i++) {
		if (s.charCodeAt(i) <= 0x20) return true;
	}
	return false;
}

/** Image sources: same-site paths or https URLs on an allowed origin (the blog bucket). */
export function safeImageSrc(
	raw: string,
	allowedOrigins: readonly string[],
): string | null {
	const src = raw.trim();
	if (!src) return null;
	if (src.startsWith("/") && !src.startsWith("//")) return src;
	try {
		const url = new URL(src);
		if (url.protocol !== "https:" && url.protocol !== "http:") return null;
		return allowedOrigins.includes(url.origin) ? src : null;
	} catch {
		return null;
	}
}

/* --------------------------------- Inline --------------------------------- */

/** Finds the closing `)` of a link target, allowing one level of nested parentheses. */
function findLinkEnd(s: string, open: number): number {
	let depth = 0;
	for (let i = open; i < s.length; i++) {
		const ch = s[i];
		if (ch === "\\") {
			i++;
			continue;
		}
		if (ch === "(") depth++;
		else if (ch === ")") {
			depth--;
			if (depth === 0) return i;
		}
	}
	return -1;
}

/** Splits `url "title"` inside a link/image target. */
function splitTarget(target: string): { url: string; title?: string } {
	const m = target.trim().match(/^(\S+)(?:\s+"([^"]*)")?$/);
	if (!m) return { url: target.trim() };
	return { url: m[1], title: m[2] };
}

export function parseInline(src: string): Inline[] {
	const out: Inline[] = [];
	let text = "";
	const flush = () => {
		if (text) out.push({ type: "text", value: text });
		text = "";
	};

	let i = 0;
	while (i < src.length) {
		const ch = src[i];

		if (
			ch === "\\" &&
			i + 1 < src.length &&
			/[\\`*_[\]()#!>-]/.test(src[i + 1])
		) {
			text += src[i + 1];
			i += 2;
			continue;
		}

		if (ch === "`") {
			const end = src.indexOf("`", i + 1);
			if (end > i + 1) {
				flush();
				out.push({ type: "code", value: src.slice(i + 1, end) });
				i = end + 1;
				continue;
			}
		}

		// ![alt](src "title") and [text](href)
		const isImage = ch === "!" && src[i + 1] === "[";
		if (isImage || ch === "[") {
			const labelStart = i + (isImage ? 2 : 1);
			const labelEnd = findLabelEnd(src, labelStart);
			if (labelEnd !== -1 && src[labelEnd + 1] === "(") {
				const targetEnd = findLinkEnd(src, labelEnd + 1);
				if (targetEnd !== -1) {
					const label = src.slice(labelStart, labelEnd);
					const { url, title } = splitTarget(
						src.slice(labelEnd + 2, targetEnd),
					);
					flush();
					if (isImage) {
						out.push({
							type: "image",
							src: url,
							alt: label.replace(/\\(.)/g, "$1"),
							title,
						});
					} else {
						out.push({ type: "link", href: url, children: parseInline(label) });
					}
					i = targetEnd + 1;
					continue;
				}
			}
		}

		// **strong** / __strong__
		if ((ch === "*" || ch === "_") && src[i + 1] === ch) {
			const marker = ch + ch;
			const end = src.indexOf(marker, i + 2);
			if (end > i + 2) {
				flush();
				out.push({
					type: "strong",
					children: parseInline(src.slice(i + 2, end)),
				});
				i = end + 2;
				continue;
			}
		}

		// *em* / _em_ (an underscore inside a word, like snake_case, is left alone)
		if (ch === "*" || (ch === "_" && !/\w/.test(src[i - 1] ?? ""))) {
			const end = findEmEnd(src, i + 1, ch);
			if (end !== -1) {
				flush();
				out.push({ type: "em", children: parseInline(src.slice(i + 1, end)) });
				i = end + 1;
				continue;
			}
		}

		text += ch;
		i++;
	}
	flush();
	return out;
}

function findLabelEnd(s: string, start: number): number {
	let depth = 0;
	for (let i = start; i < s.length; i++) {
		const ch = s[i];
		if (ch === "\\") {
			i++;
			continue;
		}
		if (ch === "[") depth++;
		else if (ch === "]") {
			if (depth === 0) return i;
			depth--;
		}
	}
	return -1;
}

function findEmEnd(s: string, start: number, marker: string): number {
	if (start >= s.length || /\s/.test(s[start]) || s[start] === marker) {
		return -1;
	}
	for (let i = start + 1; i < s.length; i++) {
		if (s[i] === "\\") {
			i++;
			continue;
		}
		if (s[i] === marker && s[i + 1] !== marker && !/\s/.test(s[i - 1])) {
			if (marker === "_" && /\w/.test(s[i + 1] ?? "")) continue;
			return i;
		}
	}
	return -1;
}

/** Plain text of inline nodes (for heading ids, TOC, JSON-LD and reading time). */
export function inlineText(nodes: Inline[]): string {
	return nodes
		.map((n) => {
			switch (n.type) {
				case "text":
				case "code":
					return n.value;
				case "image":
					return n.alt;
				default:
					return inlineText(n.children);
			}
		})
		.join("");
}

/* --------------------------------- Blocks --------------------------------- */

const HEADING_RE = /^(#{1,6})\s+(.*?)\s*#*\s*$/;
const HR_RE = /^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/;
const UL_RE = /^\s*[-*+]\s+(.*)$/;
const OL_RE = /^\s*(\d{1,9})[.)]\s+(.*)$/;
const QUOTE_RE = /^\s*>\s?(.*)$/;

/** Heading anchor id: "1. What Is The Cheapest Month?" -> "what-is-the-cheapest-month". */
export function headingId(text: string): string {
	return (
		text
			.toLowerCase()
			.normalize("NFKD")
			.replace(/[̀-ͯ]/g, "")
			.replace(/^\d+[.)]\s*/, "")
			.replace(/[^a-z0-9]+/g, "-")
			.replace(/^-+|-+$/g, "")
			.slice(0, 80) || "section"
	);
}

export function parseMarkdown(source: string): Block[] {
	const lines = source.replace(/\r\n?/g, "\n").split("\n");
	const blocks: Block[] = [];
	const usedIds = new Map<string, number>();
	const uniqueId = (base: string) => {
		const n = usedIds.get(base) ?? 0;
		usedIds.set(base, n + 1);
		return n === 0 ? base : `${base}-${n + 1}`;
	};

	let para: string[] = [];
	const flushPara = () => {
		if (para.length) {
			blocks.push({ type: "paragraph", children: parseInline(para.join(" ")) });
			para = [];
		}
	};

	let i = 0;
	while (i < lines.length) {
		const line = lines[i];

		if (!line.trim()) {
			flushPara();
			i++;
			continue;
		}

		const h = line.match(HEADING_RE);
		if (h) {
			flushPara();
			const raw = h[1].length;
			const level = (raw <= 2 ? 2 : raw === 3 ? 3 : 4) as 2 | 3 | 4;
			const children = parseInline(h[2]);
			blocks.push({
				type: "heading",
				level,
				id: uniqueId(headingId(inlineText(children))),
				children,
			});
			i++;
			continue;
		}

		if (HR_RE.test(line)) {
			flushPara();
			blocks.push({ type: "hr" });
			i++;
			continue;
		}

		if (line.trimStart().startsWith("![")) {
			const nodes = parseInline(line.trim());
			const node = nodes[0];
			if (nodes.length === 1 && node.type === "image") {
				flushPara();
				blocks.push({ ...node, type: "image" });
				i++;
				continue;
			}
		}

		if (QUOTE_RE.test(line)) {
			flushPara();
			const paragraphs: string[][] = [[]];
			while (i < lines.length && QUOTE_RE.test(lines[i])) {
				const inner = (lines[i].match(QUOTE_RE)?.[1] ?? "").trim();
				if (!inner) paragraphs.push([]);
				else paragraphs[paragraphs.length - 1].push(inner);
				i++;
			}
			blocks.push({
				type: "blockquote",
				paragraphs: paragraphs
					.filter((p) => p.length)
					.map((p) => parseInline(p.join(" "))),
			});
			continue;
		}

		const ul = line.match(UL_RE);
		const ol = line.match(OL_RE);
		if (ul || ol) {
			flushPara();
			const ordered = !ul;
			const re = ordered ? OL_RE : UL_RE;
			const start = ordered ? Number(ol?.[1] ?? 1) : 1;
			const items: string[] = [];
			while (i < lines.length) {
				const cur = lines[i];
				const m = cur.match(re);
				if (m) {
					items.push(ordered ? m[2] : m[1]);
					i++;
					continue;
				}
				// Indented continuation of the previous item.
				if (cur.trim() && /^\s{2,}/.test(cur) && items.length) {
					items[items.length - 1] += ` ${cur.trim()}`;
					i++;
					continue;
				}
				break;
			}
			blocks.push({
				type: "list",
				ordered,
				start,
				items: items.map((t) => parseInline(t)),
			});
			continue;
		}

		para.push(line.trim());
		i++;
	}
	flushPara();
	return blocks;
}

/* -------------------------------- Helpers --------------------------------- */

export interface BlogHeading {
	level: 2 | 3 | 4;
	id: string;
	text: string;
}

export function extractHeadings(blocks: Block[]): BlogHeading[] {
	return blocks.flatMap((b) =>
		b.type === "heading"
			? [{ level: b.level, id: b.id, text: inlineText(b.children) }]
			: [],
	);
}

function blockText(b: Block): string {
	switch (b.type) {
		case "heading":
		case "paragraph":
			return inlineText(b.children);
		case "list":
			return b.items.map(inlineText).join(" ");
		case "blockquote":
			return b.paragraphs.map(inlineText).join(" ");
		default:
			return "";
	}
}

export function wordCount(source: string): number {
	const text = parseMarkdown(source).map(blockText).join(" ");
	return text.split(/\s+/).filter(Boolean).length;
}

/** Minutes to read at ~220 words per minute (at least 1). */
export function readingMinutes(source: string): number {
	return Math.max(1, Math.ceil(wordCount(source) / 220));
}

export interface BlogFaq {
	question: string;
	answer: string;
}

/**
 * Pulls Q&A pairs from a "Frequently Asked Questions" (or "FAQ") H2 section:
 * each H3 is a question and the text below it, up to the next heading, is the answer.
 */
export function extractFaq(blocks: Block[]): BlogFaq[] {
	const start = blocks.findIndex(
		(b) =>
			b.type === "heading" &&
			b.level === 2 &&
			/frequently asked questions|\bfaqs?\b/i.test(inlineText(b.children)),
	);
	if (start === -1) return [];
	const faqs: BlogFaq[] = [];
	let current: BlogFaq | null = null;
	for (const b of blocks.slice(start + 1)) {
		if (b.type === "heading" && b.level === 2) break;
		if (b.type === "heading") {
			if (current?.answer) faqs.push(current);
			current = {
				question: inlineText(b.children)
					.replace(/^\d+[.)]\s*/, "")
					.trim(),
				answer: "",
			};
			continue;
		}
		if (current) {
			const t = blockText(b).trim();
			if (t) current.answer = current.answer ? `${current.answer} ${t}` : t;
		}
	}
	if (current?.answer) faqs.push(current);
	return faqs;
}

/** All image URLs a post body references (for media cleanup and size hints). */
export function referencedImageUrls(source: string): string[] {
	const urls = new Set<string>();
	const visit = (nodes: Inline[]) => {
		for (const n of nodes) {
			if (n.type === "image") urls.add(n.src);
			else if (n.type !== "text" && n.type !== "code") visit(n.children);
		}
	};
	for (const b of parseMarkdown(source)) {
		if (b.type === "image") urls.add(b.src);
		else if (b.type === "heading" || b.type === "paragraph") visit(b.children);
		else if (b.type === "list") b.items.forEach(visit);
		else if (b.type === "blockquote") b.paragraphs.forEach(visit);
	}
	return [...urls];
}

/** First paragraph's plain text (used by the SEO checklist and default excerpts). */
export function firstParagraphText(source: string): string {
	const p = parseMarkdown(source).find((b) => b.type === "paragraph");
	return p && p.type === "paragraph" ? inlineText(p.children) : "";
}
