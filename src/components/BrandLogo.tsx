import { cn } from "@/lib/utils";

type BrandLogoProps = {
  className?: string;
  title?: string;
};

export function BrandLogo({ className, title = "VastgoedMatch OS logo" }: BrandLogoProps) {
  return (
    <img
      src="/vastgoedmatch-logo.jpg"
      alt={title}
      className={cn("h-10 w-10 shrink-0 rounded-full object-cover", className)}
    />
  );
}
