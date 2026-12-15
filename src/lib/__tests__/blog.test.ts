import { describe, expect, it } from "vitest";
import { SEED_BLOG_POSTS } from "#/data/blog.seed";
import { hasPermission, resolvePermissions } from "#/lib/admin/permissions";
import {
	imageMarkdown,
	insertBlock,
	prefixLines,
	wrapSelection,
} from "#/lib/blog/editor-actions";
import {
	extractFaq,
	extractHeadings,
	type Inline,
	parseInline,
	parseMarkdown,
	readingMinutes,
	referencedImageUrls,
	safeHref,
	safeImageSrc,
} from "#/lib/blog/markdown";
import { BLOG_IMAGE_PATH, blogDisplayStatus, blogSlug } from "#/lib/blog/posts";

describe("parseMarkdown", () => {
	it("parses headings with unique anchor ids", () => {
		const blocks = parseMarkdown(
			"## Toyota RAV4\n\n### 1. What Is It?\n\n## Toyota RAV4",
		);
		expect(extractHeadings(blocks)).toEqual([
			{ level: 2, id: "toyota-rav4", text: "Toyota RAV4" },
			{ level: 3, id: "what-is-it", text: "1. What Is It?" },
			{ level: 2, id: "toyota-rav4-2", text: "Toyota RAV4" },
		]);
	});

	it("treats a body # as an H2 (the page already has the H1)", () => {
		const [b] = parseMarkdown("# Title in body");
		expect(b).toMatchObject({ type: "heading", level: 2 });
	});

	it("parses bullet and numbered lists", () => {
		const blocks = parseMarkdown("- one\n- **two**\n\n3. a\n4. b");
		expect(blocks[0]).toMatchObject({ type: "list", ordered: false });
		expect(blocks[1]).toMatchObject({ type: "list", ordered: true, start: 3 });
		if (blocks[0].type !== "list") throw new Error("expected list");
		expect(blocks[0].items[1]).toEqual([
			{ type: "strong", children: [{ type: "text", value: "two" }] },
		]);
	});

	it("joins paragraph lines and keeps a bold paragraph as a paragraph", () => {
		const blocks = parseMarkdown(
			"**1. Has the car been in an accident?**\nYes.",
		);
		expect(blocks).toHaveLength(1);
		expect(blocks[0].type).toBe("paragraph");
	});

	it("parses blockquotes, rules and standalone images", () => {
		const blocks = parseMarkdown(
			'> quoted\n\n---\n\n![A silver RAV4](https://x.supabase.co/a.jpg "On the lot")',
		);
		expect(blocks.map((b) => b.type)).toEqual(["blockquote", "hr", "image"]);
		expect(blocks[2]).toMatchObject({
			alt: "A silver RAV4",
			title: "On the lot",
		});
	});
});

describe("parseInline", () => {
	it("parses bold, italic, code and links", () => {
		const nodes = parseInline("a **b** *c* `d` [e](/inventory)");
		expect(nodes.map((n: Inline) => n.type)).toEqual([
			"text",
			"strong",
			"text",
			"em",
			"text",
			"code",
			"text",
			"link",
		]);
	});

	it("keeps parentheses inside link URLs and leaves snake_case alone", () => {
		const [link] = parseInline(
			"[wiki](https://en.wikipedia.org/wiki/SUV_(vehicle))",
		);
		expect(link).toMatchObject({
			type: "link",
			href: "https://en.wikipedia.org/wiki/SUV_(vehicle)",
		});
		expect(parseInline("snake_case_name")).toEqual([
			{ type: "text", value: "snake_case_name" },
		]);
	});

	it("does not treat a lone * or ** as markup", () => {
		expect(parseInline("5 * 3 and ** alone")).toEqual([
			{ type: "text", value: "5 * 3 and ** alone" },
		]);
	});
});

describe("URL safety", () => {
	it("drops script and data links", () => {
		expect(safeHref("javascript:alert(1)")).toBeNull();
		expect(safeHref(" JaVaScRiPt:alert(1)")).toBeNull();
		expect(safeHref("data:text/html,<script>")).toBeNull();
		expect(safeHref("//evil.example")).toBeNull();
		expect(safeHref("vbscript:x")).toBeNull();
	});

	it("allows web, mail, phone and same-site links", () => {
		expect(safeHref("https://www.nhtsa.gov/")).toBe("https://www.nhtsa.gov/");
		expect(safeHref("mailto:a@b.com")).toBe("mailto:a@b.com");
		expect(safeHref("tel:+14255550100")).toBe("tel:+14255550100");
		expect(safeHref("/financing")).toBe("/financing");
		expect(safeHref("#faq")).toBe("#faq");
	});

	it("only allows images from the blog bucket origin or this site", () => {
		const origins = ["https://abc.supabase.co"];
		expect(
			safeImageSrc("https://abc.supabase.co/storage/v1/x.jpg", origins),
		).toBe("https://abc.supabase.co/storage/v1/x.jpg");
		expect(
			safeImageSrc("https://tracker.example/pixel.gif", origins),
		).toBeNull();
		expect(safeImageSrc("javascript:alert(1)", origins)).toBeNull();
		expect(safeImageSrc("/og/home.jpg", origins)).toBe("/og/home.jpg");
		expect(safeImageSrc("#uploading-1", origins)).toBeNull();
	});
});

describe("blog helpers", () => {
	it("builds URL slugs", () => {
		expect(blogSlug("Best Used SUVs Under $20,000 in 2026")).toBe(
			"best-used-suvs-under-20000-in-2026",
		);
		expect(blogSlug("  Used Cars in Everett, WA!  ")).toBe(
			"used-cars-in-everett-wa",
		);
		expect(blogSlug("Café ")).toBe("cafe");
	});

	it("estimates reading time at ~220 wpm", () => {
		expect(readingMinutes("")).toBe(1);
		expect(readingMinutes(Array(441).fill("word").join(" "))).toBe(3);
	});

	it("extracts FAQ pairs for FAQPage structured data", () => {
		const md = [
			"## Intro",
			"Text.",
			"## Frequently Asked Questions",
			"### 1. Is December A Good Time?",
			"Yes, often.",
			"### Do dealers negotiate?",
			"**Usually.** Ask.",
			"## Conclusion",
			"### Not a question",
			"Nope.",
		].join("\n\n");
		expect(extractFaq(parseMarkdown(md))).toEqual([
			{ question: "Is December A Good Time?", answer: "Yes, often." },
			{ question: "Do dealers negotiate?", answer: "Usually. Ask." },
		]);
	});

	it("lists image URLs used in a post", () => {
		expect(
			referencedImageUrls(
				"![a](https://x/1.jpg)\n\nText ![b](https://x/2.jpg) more",
			),
		).toEqual(["https://x/1.jpg", "https://x/2.jpg"]);
	});

	it("derives display status from publish date", () => {
		const now = new Date("2026-12-14T12:00:00Z");
		expect(blogDisplayStatus("draft", null, now)).toBe("draft");
		expect(blogDisplayStatus("published", "2026-12-01T00:00:00Z", now)).toBe(
			"published",
		);
		expect(blogDisplayStatus("published", "2026-12-20T00:00:00Z", now)).toBe(
			"scheduled",
		);
	});

	it("accepts only blog storage paths", () => {
		expect(BLOG_IMAGE_PATH.test("blog/library/mj2k3-ab12cd34.jpg")).toBe(true);
		expect(
			BLOG_IMAGE_PATH.test("blog/0b7a5c1e-2f3d-4c5b-9a8e-7d6c5b4a3f21/x.webp"),
		).toBe(true);
		expect(BLOG_IMAGE_PATH.test("vehicles/drafts/x.jpg")).toBe(false);
		expect(BLOG_IMAGE_PATH.test("blog/../vehicles/x.jpg")).toBe(false);
		expect(BLOG_IMAGE_PATH.test("leads/abc/x.jpg")).toBe(false);
	});
});

describe("editor actions", () => {
	it("wraps the selection or a placeholder", () => {
		expect(wrapSelection("buy now", 4, 7, "**", "**", "x")).toEqual({
			value: "buy **now**",
			selectionStart: 6,
			selectionEnd: 9,
		});
		expect(wrapSelection("", 0, 0, "*", "*", "italic").value).toBe("*italic*");
	});

	it("removes bold/italic when applied to already-wrapped text", () => {
		// Markers just outside the selection (the state right after clicking Bold).
		expect(wrapSelection("buy **now**", 6, 9, "**", "**", "x")).toEqual({
			value: "buy now",
			selectionStart: 4,
			selectionEnd: 7,
		});
		// Markers selected along with the text.
		expect(wrapSelection("buy **now**", 4, 11, "**", "**", "x")).toEqual({
			value: "buy now",
			selectionStart: 4,
			selectionEnd: 7,
		});
		expect(wrapSelection("a *b* c", 3, 4, "*", "*", "x").value).toBe("a b c");
		expect(wrapSelection("a *b* c", 2, 5, "*", "*", "x").value).toBe("a b c");
	});

	it("does not treat bold markers as italic, and vice versa", () => {
		// Italic on bold text adds italic, it doesn't strip a star off the bold.
		expect(wrapSelection("**b**", 2, 3, "*", "*", "x").value).toBe("***b***");
		expect(wrapSelection("**b**", 0, 5, "*", "*", "x").value).toBe("***b***");
		// Bold on italic text adds bold.
		expect(wrapSelection("*b*", 1, 2, "**", "**", "x").value).toBe("***b***");
		// Bold+italic: each toggle removes only its own markers.
		expect(wrapSelection("***b***", 3, 4, "**", "**", "x").value).toBe("*b*");
		expect(wrapSelection("***b***", 3, 4, "*", "*", "x").value).toBe("**b**");
		// Links are never toggled.
		expect(wrapSelection("[a](/x)", 1, 2, "[", "](/x)", "x").value).toBe(
			"[[a](/x)](/x)",
		);
	});

	it("toggles line prefixes", () => {
		const on = prefixLines("a\nb", 0, 3, "- ");
		expect(on.value).toBe("- a\n- b");
		expect(prefixLines(on.value, 0, on.value.length, "- ").value).toBe("a\nb");
		expect(prefixLines("x\ny", 0, 3, "1. ").value).toBe("1. x\n2. y");
		expect(prefixLines("### Old", 0, 7, "## ").value).toBe("## Old");
	});

	it("inserts blocks on their own line", () => {
		expect(insertBlock("one two", 3, 3, "![a](u)").value).toBe(
			"one\n\n![a](u)\n\n two",
		);
		expect(insertBlock("", 0, 0, "---").value).toBe("---\n");
	});

	it("escapes alt text and URL characters in image markdown", () => {
		expect(imageMarkdown("a [b]", "https://x/a b(1).jpg")).toBe(
			"![a \\[b\\]](https://x/a%20b%281%29.jpg)",
		);
		const [img] = parseMarkdown(imageMarkdown("a [b]", "https://x/c.jpg"));
		expect(img).toMatchObject({ type: "image", alt: "a [b]" });
	});
});

describe("blog permission", () => {
	it("is given to owners and managers only", () => {
		const as = (role: "owner" | "manager" | "sales" | "inventory_photo") => ({
			role,
			permissions: resolvePermissions(role),
		});
		expect(hasPermission(as("owner"), "blog.manage")).toBe(true);
		expect(hasPermission(as("manager"), "blog.manage")).toBe(true);
		expect(hasPermission(as("sales"), "blog.manage")).toBe(false);
		expect(hasPermission(as("inventory_photo"), "blog.manage")).toBe(false);
	});
});

describe("seeded articles", () => {
	it("are well-formed", () => {
		expect(SEED_BLOG_POSTS).toHaveLength(5);
		const slugs = new Set<string>();
		for (const p of SEED_BLOG_POSTS) {
			expect(blogSlug(p.slug)).toBe(p.slug);
			expect(slugs.has(p.slug)).toBe(false);
			slugs.add(p.slug);
			expect(p.title.length).toBeGreaterThan(10);
			expect(p.excerpt.length).toBeGreaterThan(50);
			// Title is rendered by the page; it must not be repeated as a body heading.
			expect(p.contentMd).not.toMatch(/^# /m);
			// Bold markers are balanced and no stray Google Docs glitches remain.
			expect((p.contentMd.match(/\*\*/g) ?? []).length % 2).toBe(0);
			expect(p.contentMd).not.toMatch(/autoroyalautosales\.com/);
			// Every link is safe to render.
			for (const m of p.contentMd.matchAll(/\]\(([^)\s]+)\)/g)) {
				expect(safeHref(m[1])).not.toBeNull();
			}
			// Every article has an FAQ section for FAQPage structured data.
			expect(
				extractFaq(parseMarkdown(p.contentMd)).length,
			).toBeGreaterThanOrEqual(5);
		}
	});
});
