import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Button } from "#/components/ui/button";
import {
	hasTracking,
	loadTrackingScripts,
	readTrackingConsent,
	saveTrackingConsent,
	type TrackingConsent,
} from "#/lib/analytics";

/**
 * Analytics / advertising cookie choice. Renders nothing unless GA4 or Meta Pixel is
 * configured. Nothing loads until the visitor accepts; "Decline" is as easy as "Accept".
 */
export function CookieConsent() {
	const [choice, setChoice] = useState<TrackingConsent | null | "unknown">(
		"unknown",
	);

	useEffect(() => {
		if (!hasTracking) return;
		const saved = readTrackingConsent();
		setChoice(saved);
		if (saved === "granted") loadTrackingScripts();
		const reopen = () => setChoice(null);
		window.addEventListener("ar:cookie-settings", reopen);
		return () => window.removeEventListener("ar:cookie-settings", reopen);
	}, []);

	if (!hasTracking || choice !== null) return null;

	const decide = (value: TrackingConsent) => {
		saveTrackingConsent(value);
		setChoice(value);
		if (value === "granted") loadTrackingScripts();
	};

	return (
		<section
			aria-label="Cookie choices"
			className="fixed inset-x-3 bottom-[calc(84px+env(safe-area-inset-bottom))] z-50 mx-auto max-w-[640px] rounded-lg border bg-card p-4 text-sm shadow-float lg:bottom-4"
		>
			<p className="text-text-2">
				We&apos;d like to use analytics and advertising cookies to understand
				how the site is used and to measure our ads. They&apos;re off unless you
				accept.{" "}
				<Link to="/privacy-policy" className="underline underline-offset-2">
					Privacy Policy
				</Link>
			</p>
			<div className="mt-3 flex flex-wrap gap-2">
				<Button size="sm" onClick={() => decide("granted")}>
					Accept
				</Button>
				<Button size="sm" variant="outline" onClick={() => decide("denied")}>
					Decline
				</Button>
			</div>
		</section>
	);
}

/** Footer link that reopens the cookie banner. */
export function CookieSettingsLink({ className }: { className?: string }) {
	if (!hasTracking) return null;
	return (
		<button
			type="button"
			className={className}
			onClick={() => window.dispatchEvent(new Event("ar:cookie-settings"))}
		>
			Cookie settings
		</button>
	);
}
