import { cn } from "@/lib/utils";

type BrandLogoProps = {
  className?: string;
  title?: string;
};

export function BrandLogo({ className, title = "TestAannemer logo" }: BrandLogoProps) {
  return (
    <svg
      viewBox="0 0 100 100"
      role="img"
      aria-label={title}
      className={cn("h-10 w-10 shrink-0", className)}
      xmlns="http://www.w3.org/2000/svg"
    >
      <rect width="100" height="100" rx="18" fill="#174E43" />
      <path
        d="M13 61A48 48 0 0 1 61 13h3v29a19 19 0 0 0-22 19H13Z"
        fill="#F1EFED"
      />
      <circle cx="61" cy="62" r="15" fill="#CDE58C" />
    </svg>
  );
}
