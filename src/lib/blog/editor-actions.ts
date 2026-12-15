/** Pure text edits for the Markdown toolbar. Each returns the new value and selection. */

export interface TextEdit {
	value: string;
	selectionStart: number;
	selectionEnd: number;
}

/** Length of the run of `ch` ending at `to` (exclusive), counted backwards. */
function runBefore(value: string, to: number, ch: string): number {
	let n = 0;
	while (to - n - 1 >= 0 && value[to - n - 1] === ch) n++;
	return n;
}

/** Length of the run of `ch` starting at `from`. */
function runAfter(value: string, from: number, ch: string): number {
	let n = 0;
	while (from + n < value.length && value[from + n] === ch) n++;
	return n;
}

/**
 * Does a run of `run` marker characters contain a marker of width `width`?
 * Italic (1) needs an odd run (`*` or `***`), so `**bold**` is not italic;
 * bold (2) needs at least two (`**` or `***`).
 */
function runHasMarker(run: number, width: number): boolean {
	return width === 1 ? run % 2 === 1 : run >= width;
}

/**
 * Wrap the selection (or a placeholder) in markers: **bold**, *italic*, [text](url).
 * For symmetric emphasis markers (`**`, `*`), applying them to text that is
 * already wrapped removes them instead (toggle), whether the markers sit just
 * outside the selection or are part of it.
 */
export function wrapSelection(
	value: string,
	start: number,
	end: number,
	before: string,
	after: string,
	placeholder: string,
): TextEdit {
	if (before === after && /^(\*+|_+)$/.test(before) && end > start) {
		const ch = before[0];
		const w = before.length;
		// Markers just outside the selection: **[text]**
		if (
			runHasMarker(runBefore(value, start, ch), w) &&
			runHasMarker(runAfter(value, end, ch), w)
		) {
			const next =
				value.slice(0, start - w) +
				value.slice(start, end) +
				value.slice(end + w);
			return {
				value: next,
				selectionStart: start - w,
				selectionEnd: end - w,
			};
		}
		// Markers inside the selection: [**text**]
		const sel = value.slice(start, end);
		if (
			sel.length > 2 * w &&
			runHasMarker(runAfter(sel, 0, ch), w) &&
			runHasMarker(runBefore(sel, sel.length, ch), w)
		) {
			const inner = sel.slice(w, sel.length - w);
			return {
				value: value.slice(0, start) + inner + value.slice(end),
				selectionStart: start,
				selectionEnd: start + inner.length,
			};
		}
	}
	const selected = value.slice(start, end) || placeholder;
	const next =
		value.slice(0, start) + before + selected + after + value.slice(end);
	return {
		value: next,
		selectionStart: start + before.length,
		selectionEnd: start + before.length + selected.length,
	};
}

/** Expand a selection to whole lines. */
function lineBounds(value: string, start: number, end: number) {
	const lineStart = value.lastIndexOf("\n", start - 1) + 1;
	const nl = value.indexOf("\n", end);
	const lineEnd = nl === -1 ? value.length : nl;
	return { lineStart, lineEnd };
}

const LINE_PREFIX_RE = /^(#{1,6}\s+|>\s?|[-*+]\s+|\d+[.)]\s+)/;

/**
 * Set a block prefix on every selected line ("## ", "### ", "> ", "- ", "1. ").
 * Applying the same prefix again removes it (toggle).
 */
export function prefixLines(
	value: string,
	start: number,
	end: number,
	prefix: "## " | "### " | "> " | "- " | "1. ",
): TextEdit {
	const { lineStart, lineEnd } = lineBounds(value, start, end);
	const lines = value.slice(lineStart, lineEnd).split("\n");
	const isOrdered = prefix === "1. ";
	const already = lines.every((l) =>
		isOrdered ? /^\d+[.)]\s+/.test(l) : l.startsWith(prefix),
	);
	const out = lines.map((l, i) => {
		const bare = l.replace(LINE_PREFIX_RE, "");
		if (already) return bare;
		if (!bare.trim()) return l;
		return (isOrdered ? `${i + 1}. ` : prefix) + bare;
	});
	const replaced = out.join("\n");
	return {
		value: value.slice(0, lineStart) + replaced + value.slice(lineEnd),
		selectionStart: lineStart,
		selectionEnd: lineStart + replaced.length,
	};
}

/** Insert a block (image, rule) on its own line, with blank lines around it. */
export function insertBlock(
	value: string,
	start: number,
	end: number,
	block: string,
): TextEdit {
	const before = value.slice(0, start);
	const after = value.slice(end);
	const lead = !before
		? ""
		: before.endsWith("\n\n")
			? ""
			: before.endsWith("\n")
				? "\n"
				: "\n\n";
	const trail = !after
		? "\n"
		: after.startsWith("\n\n")
			? ""
			: after.startsWith("\n")
				? "\n"
				: "\n\n";
	const next = before + lead + block + trail + after;
	const cursor = before.length + lead.length + block.length;
	return { value: next, selectionStart: cursor, selectionEnd: cursor };
}

/** Markdown for an image; brackets/parens in alt text are escaped. */
export function imageMarkdown(alt: string, url: string): string {
	const safeAlt = alt.replace(/([[\]\\])/g, "\\$1");
	const safeUrl = url.replace(
		/[()\s]/g,
		(c) => `%${c.charCodeAt(0).toString(16).toUpperCase().padStart(2, "0")}`,
	);
	return `![${safeAlt}](${safeUrl})`;
}
