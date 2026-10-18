import { VehiclePicture } from '@/art/scene';
import type { CarSpec } from '@/art/vehicles';
import { cn } from '@/lib/utils';

/**
 * Car artwork for app pages, in the same flat style as the home page. (These replaced the
 * earlier WebGL viewers; the props are kept so call sites didn't change. `yaw`, `pitch`,
 * `cameraYaw`, `cameraPitch` and `zoom` are accepted and ignored.)
 */

export function CarPicture({ spec, alt, className }: { spec: CarSpec; alt: string; className?: string; yaw?: number; pitch?: number }) {
  return <VehiclePicture spec={spec} alt={alt} className={cn('mx-auto max-w-[360px]', className)} />;
}

/** A vehicle "on stage": it sits on a strip of road with its wheels turning. */
export function CarStage({ spec, className, label }: { spec: CarSpec; className?: string; label?: string; cameraYaw?: number; cameraPitch?: number; zoom?: number }) {
  return (
    <div className={cn('relative flex items-end justify-center overflow-hidden rounded-[var(--radius-2xl)] bg-[linear-gradient(180deg,#FBE3C9_0%,#F4EFE6_70%)]', className)} role="img" aria-label={label}>
      <div aria-hidden className="absolute inset-x-0 bottom-0 h-[22%] bg-[#2A2D35]">
        <div className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 bg-[repeating-linear-gradient(90deg,#F4EFE6_0_28px,transparent_28px_56px)] opacity-60 motion-safe:animate-[sp-road_0.9s_linear_infinite]" />
      </div>
      <div className="relative mb-[9%] w-[78%] max-w-[460px]">
        <VehiclePicture spec={spec} drive driver />
      </div>
    </div>
  );
}
