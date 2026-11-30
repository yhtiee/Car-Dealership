import {
	siAudi,
	siBmw,
	siCadillac,
	siChevrolet,
	siFord,
	siHonda,
	siHyundai,
	siJeep,
	siKia,
	siNissan,
	siPorsche,
	siRam,
	siSubaru,
	siTesla,
	siToyota,
	siVolkswagen,
} from "simple-icons";

type Brand = { name: string; path?: string; Mark?: () => React.ReactElement };

/** simple-icons has no Mercedes-Benz mark: three-pointed star in a ring. */
function MercedesMark() {
	return (
		<svg viewBox="0 0 24 24" className="size-full" aria-hidden="true">
			<circle
				cx="12"
				cy="12"
				r="10.6"
				fill="none"
				stroke="currentColor"
				strokeWidth="1.3"
			/>
			<path
				fill="currentColor"
				d="M12 1.9 13.15 11.3 20.75 17.05 12 13.3 3.25 17.05 10.85 11.3Z"
			/>
		</svg>
	);
}

/** simple-icons has no Lexus mark: stylised L inside an ellipse. */
function LexusMark() {
	return (
		<svg viewBox="0 0 24 24" className="size-full" aria-hidden="true">
			<ellipse
				cx="12"
				cy="12"
				rx="11"
				ry="8"
				fill="none"
				stroke="currentColor"
				strokeWidth="1.4"
			/>
			<path
				fill="currentColor"
				d="M10.6 5.2h1.6l-2.7 11.1h9.6c-.4.5-.9 1-1.5 1.3H7.4Z"
			/>
		</svg>
	);
}

const BRANDS: Brand[] = [
	{ name: "Mercedes-Benz", Mark: MercedesMark },
	{ name: "BMW", path: siBmw.path },
	{ name: "Audi", path: siAudi.path },
	{ name: "Porsche", path: siPorsche.path },
	{ name: "Lexus", Mark: LexusMark },
	{ name: "Tesla", path: siTesla.path },
	{ name: "Cadillac", path: siCadillac.path },
	{ name: "Toyota", path: siToyota.path },
	{ name: "Honda", path: siHonda.path },
	{ name: "Ford", path: siFord.path },
	{ name: "Chevrolet", path: siChevrolet.path },
	{ name: "Jeep", path: siJeep.path },
	{ name: "Ram", path: siRam.path },
	{ name: "Volkswagen", path: siVolkswagen.path },
	{ name: "Hyundai", path: siHyundai.path },
	{ name: "Nissan", path: siNissan.path },
	{ name: "Kia", path: siKia.path },
	{ name: "Subaru", path: siSubaru.path },
];

function BrandTile({ brand }: { brand: Brand }) {
	const { Mark, path } = brand;
	return (
		<li className="flex h-[104px] w-[148px] flex-none flex-col items-center justify-center gap-3 rounded-2xl border border-glass-border bg-glass/60 backdrop-blur-md transition-colors hover:border-[var(--acc-d)] sm:h-[112px] sm:w-[160px]">
			<span className="size-9 text-foreground/85">
				{Mark ? (
					<Mark />
				) : (
					<svg
						viewBox="0 0 24 24"
						className="size-full"
						fill="currentColor"
						aria-hidden="true"
					>
						<path d={path} />
					</svg>
				)}
			</span>
			<span className="text-[13px] font-medium text-foreground/90">
				{brand.name}
			</span>
		</li>
	);
}

/**
 * Infinite brand marquee. The list renders twice and slides -50%, so the loop is seamless;
 * it pauses on hover and stops (becomes a scroll row) for reduced-motion users.
 */
export function BrandCarousel() {
	return (
		<div className="brand-marquee">
			<p className="mx-auto mb-4 w-fit rounded-full text-center text-[13px] font-semibold uppercase tracking-[0.24em] text-[#d4d4d4] light:bg-black/55 light:px-4 light:py-1.5 light:text-white light:backdrop-blur-md">
				Trusted brands
			</p>
			<div className="brand-marquee-view">
				<div className="brand-marquee-track">
					<ul className="flex gap-4" aria-label="Trusted brands">
						{BRANDS.map((b) => (
							<BrandTile key={b.name} brand={b} />
						))}
					</ul>
					<ul className="flex gap-4" aria-hidden="true">
						{BRANDS.map((b) => (
							<BrandTile key={b.name} brand={b} />
						))}
					</ul>
				</div>
			</div>
		</div>
	);
}
