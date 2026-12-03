import { Camera, ScanBarcode, VideoOff } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "#/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "#/components/ui/dialog";
import { SAMPLE_SCAN_VINS } from "#/lib/admin/vin-decoder";
import { isVinFormat, normaliseVin } from "#/lib/vin";

interface BarcodeDetectorLike {
	detect: (source: ImageBitmapSource) => Promise<{ rawValue?: string }[]>;
}

declare global {
	interface Window {
		BarcodeDetector?: new (options?: {
			formats?: string[];
		}) => BarcodeDetectorLike;
	}
}

export function VinScannerDialog({
	open,
	onOpenChange,
	onDetected,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	onDetected: (vin: string) => void;
}) {
	const videoRef = useRef<HTMLVideoElement | null>(null);
	const [cameraState, setCameraState] = useState<
		"idle" | "starting" | "active" | "unsupported"
	>("idle");
	const [cameraNote, setCameraNote] = useState<string | null>(null);

	useEffect(() => {
		if (!open) {
			setCameraState("idle");
			setCameraNote(null);
			return;
		}

		let stream: MediaStream | null = null;
		let rafId = 0;
		let cancelled = false;

		const startCamera = async () => {
			if (
				typeof navigator === "undefined" ||
				!navigator.mediaDevices?.getUserMedia
			) {
				setCameraState("unsupported");
				setCameraNote(
					"Camera access isn't available in this browser. Pick a sample barcode below to simulate a scan.",
				);
				return;
			}

			setCameraState("starting");
			try {
				stream = await navigator.mediaDevices.getUserMedia({
					video: { facingMode: { ideal: "environment" } },
					audio: false,
				});
				if (cancelled) {
					for (const t of stream.getTracks()) t.stop();
					return;
				}
				if (videoRef.current) {
					videoRef.current.srcObject = stream;
					await videoRef.current.play();
				}
				setCameraState("active");

				if (typeof window !== "undefined" && window.BarcodeDetector) {
					const detector = new window.BarcodeDetector({
						formats: ["code_39", "data_matrix", "code_128", "qr_code"],
					});
					const scanLoop = async () => {
						if (cancelled || !videoRef.current) return;
						try {
							const results = await detector.detect(videoRef.current);
							for (const r of results) {
								if (!r.rawValue) continue;
								const cleaned = normaliseVin(r.rawValue);
								if (isVinFormat(cleaned)) {
									onDetected(cleaned);
									onOpenChange(false);
									return;
								}
							}
						} catch {
							// Ignore frame decode errors
						}
						rafId = window.requestAnimationFrame(scanLoop);
					};
					rafId = window.requestAnimationFrame(scanLoop);
				} else {
					setCameraNote(
						"Live barcode detection isn't supported in this desktop/Safari engine — use a sample barcode below to test the scan flow.",
					);
				}
			} catch {
				if (!cancelled) {
					setCameraState("unsupported");
					setCameraNote(
						"Camera permission denied or no camera detected. Use a sample VIN barcode below to simulate scanning.",
					);
				}
			}
		};

		startCamera();

		return () => {
			cancelled = true;
			if (rafId) window.cancelAnimationFrame(rafId);
			if (stream) {
				for (const t of stream.getTracks()) t.stop();
			}
		};
	}, [open, onDetected, onOpenChange]);

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="sm:max-w-lg">
				<DialogHeader>
					<DialogTitle className="flex items-center gap-2">
						<ScanBarcode className="size-4 text-brand" />
						Scan VIN barcode
					</DialogTitle>
					<DialogDescription>
						Align the door-jamb or windshield VIN barcode inside the frame, or
						select a sample barcode below in demo mode.
					</DialogDescription>
				</DialogHeader>

				{/* Camera viewfinder */}
				<div className="relative aspect-[16/9] overflow-hidden rounded-lg border bg-muted">
					{cameraState === "active" || cameraState === "starting" ? (
						<>
							<video
								ref={videoRef}
								muted
								playsInline
								className="size-full object-cover"
							/>
							<div className="pointer-events-none absolute inset-0 grid place-items-center">
								<div className="h-16 w-[80%] rounded-md border-2 border-primary/80 shadow-[0_0_0_9999px_rgb(0_0_0/0.45)]" />
							</div>
						</>
					) : (
						<div className="flex size-full flex-col items-center justify-center gap-2 p-6 text-center text-xs text-muted-foreground">
							{cameraState === "unsupported" ? (
								<VideoOff className="size-6 opacity-60" />
							) : (
								<Camera className="size-6 opacity-60" />
							)}
							<p className="max-w-xs leading-relaxed">
								{cameraNote ?? "Initializing camera…"}
							</p>
						</div>
					)}
				</div>

				{cameraState === "active" && cameraNote && (
					<p className="text-xs text-muted-foreground">{cameraNote}</p>
				)}

				{/* Demo sample barcodes */}
				<div className="space-y-2">
					<p className="text-xs font-medium text-muted-foreground">
						Simulate door-jamb barcode scan (demo)
					</p>
					<div className="grid max-h-52 gap-1.5 overflow-y-auto pr-1">
						{SAMPLE_SCAN_VINS.map((sample) => (
							<button
								key={sample.vin}
								type="button"
								onClick={() => {
									onDetected(sample.vin);
									onOpenChange(false);
								}}
								className="flex items-center justify-between gap-3 rounded-md border bg-card px-3 py-2 text-left transition-colors hover:border-primary/50 hover:bg-muted/50"
							>
								<div className="min-w-0">
									<p className="truncate text-xs font-semibold text-foreground">
										{sample.label}
									</p>
									<p className="truncate text-[11px] text-muted-foreground">
										{sample.sublabel}
									</p>
								</div>
								<span className="shrink-0 rounded bg-muted px-2 py-1 text-xs font-medium tracking-wide tabular-nums text-foreground">
									{sample.vin}
								</span>
							</button>
						))}
					</div>
				</div>

				<div className="flex justify-end">
					<Button
						type="button"
						variant="outline"
						size="admin"
						onClick={() => onOpenChange(false)}
					>
						Close
					</Button>
				</div>
			</DialogContent>
		</Dialog>
	);
}
