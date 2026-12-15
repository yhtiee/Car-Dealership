import {
	Bold,
	Heading2,
	Heading3,
	ImagePlus,
	Images,
	Italic,
	Link2,
	List,
	ListOrdered,
	Minus,
	Quote,
	Redo2,
	Undo2,
} from "lucide-react";
import type { RefObject } from "react";
import { Button } from "#/components/ui/button";
import {
	Tooltip,
	TooltipContent,
	TooltipTrigger,
} from "#/components/ui/tooltip";
import {
	insertBlock,
	prefixLines,
	type TextEdit,
	wrapSelection,
} from "#/lib/blog/editor-actions";

export function applyEdit(
	textarea: HTMLTextAreaElement | null,
	edit: TextEdit,
	setValue: (v: string) => void,
) {
	setValue(edit.value);
	if (!textarea) return;
	requestAnimationFrame(() => {
		textarea.focus();
		textarea.setSelectionRange(edit.selectionStart, edit.selectionEnd);
	});
}

export function MarkdownToolbar({
	textareaRef,
	value,
	onChange,
	onPickImage,
	onOpenLibrary,
	onUndo,
	onRedo,
	canUndo = false,
	canRedo = false,
	disabled,
}: {
	textareaRef: RefObject<HTMLTextAreaElement | null>;
	value: string;
	onChange: (v: string) => void;
	onPickImage: () => void;
	/** Opens the post's image library (settings drawer). */
	onOpenLibrary?: () => void;
	/** Step back / forward one change in the editor's history. */
	onUndo?: () => void;
	onRedo?: () => void;
	canUndo?: boolean;
	canRedo?: boolean;
	disabled?: boolean;
}) {
	const run = (fn: (v: string, s: number, e: number) => TextEdit) => {
		const ta = textareaRef.current;
		const s = ta?.selectionStart ?? value.length;
		const e = ta?.selectionEnd ?? value.length;
		applyEdit(ta, fn(value, s, e), onChange);
	};

	const tools = [
		{
			label: "Heading (H2)",
			icon: Heading2,
			action: () => run((v, s, e) => prefixLines(v, s, e, "## ")),
		},
		{
			label: "Subheading (H3)",
			icon: Heading3,
			action: () => run((v, s, e) => prefixLines(v, s, e, "### ")),
		},
		{
			label: "Bold",
			icon: Bold,
			action: () =>
				run((v, s, e) => wrapSelection(v, s, e, "**", "**", "bold text")),
		},
		{
			label: "Italic",
			icon: Italic,
			action: () =>
				run((v, s, e) => wrapSelection(v, s, e, "*", "*", "italic text")),
		},
		{
			label: "Link",
			icon: Link2,
			action: () => {
				const url = window.prompt("Link address (https://… or /inventory)");
				if (!url) return;
				run((v, s, e) =>
					wrapSelection(v, s, e, "[", `](${url.trim()})`, "link text"),
				);
			},
		},
		{
			label: "Bulleted list",
			icon: List,
			action: () => run((v, s, e) => prefixLines(v, s, e, "- ")),
		},
		{
			label: "Numbered list",
			icon: ListOrdered,
			action: () => run((v, s, e) => prefixLines(v, s, e, "1. ")),
		},
		{
			label: "Quote",
			icon: Quote,
			action: () => run((v, s, e) => prefixLines(v, s, e, "> ")),
		},
		{
			label: "Divider",
			icon: Minus,
			action: () => run((v, s, e) => insertBlock(v, s, e, "---")),
		},
	];

	return (
		<div
			role="toolbar"
			aria-label="Formatting"
			className="flex flex-wrap items-center gap-0.5 border-b bg-muted/40 px-1.5 py-1"
		>
			{onUndo && onRedo && (
				<>
					{(
						[
							["Undo", "Ctrl+Z", Undo2, onUndo, canUndo],
							["Redo", "Ctrl+Shift+Z", Redo2, onRedo, canRedo],
						] as const
					).map(([label, keys, Icon, action, enabled]) => (
						<Tooltip key={label}>
							<TooltipTrigger asChild>
								<Button
									type="button"
									variant="ghost"
									size="admin-icon"
									aria-label={label}
									aria-keyshortcuts={
										keys === "Ctrl+Z" ? "Control+Z" : "Control+Shift+Z"
									}
									disabled={disabled || !enabled}
									onMouseDown={(e) => e.preventDefault()}
									onClick={action}
								>
									<Icon className="size-4" />
								</Button>
							</TooltipTrigger>
							<TooltipContent>
								{label} ({keys})
							</TooltipContent>
						</Tooltip>
					))}
					<span className="mx-1 h-5 w-px bg-border" aria-hidden />
				</>
			)}
			{tools.map((t) => (
				<Tooltip key={t.label}>
					<TooltipTrigger asChild>
						<Button
							type="button"
							variant="ghost"
							size="admin-icon"
							aria-label={t.label}
							disabled={disabled}
							onMouseDown={(e) => e.preventDefault()}
							onClick={t.action}
						>
							<t.icon className="size-4" />
						</Button>
					</TooltipTrigger>
					<TooltipContent>{t.label}</TooltipContent>
				</Tooltip>
			))}
			<span className="mx-1 h-5 w-px bg-border" aria-hidden />
			<Button
				type="button"
				variant="ghost"
				size="admin-sm"
				disabled={disabled}
				onMouseDown={(e) => e.preventDefault()}
				onClick={onPickImage}
			>
				<ImagePlus className="size-4" />
				Image
			</Button>
			{onOpenLibrary && (
				<Button
					type="button"
					variant="ghost"
					size="admin-sm"
					disabled={disabled}
					onMouseDown={(e) => e.preventDefault()}
					onClick={onOpenLibrary}
				>
					<Images className="size-4" />
					Library
				</Button>
			)}
			<span className="ml-auto hidden pr-2 text-xs text-muted-foreground sm:inline">
				Paste or drop images into the text
			</span>
		</div>
	);
}
