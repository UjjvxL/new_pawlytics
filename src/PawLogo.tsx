interface PawLogoProps {
  size?: number;
  color?: string;
  className?: string;
}

export default function PawLogo({ size = 22, color = "currentColor", className = "" }: PawLogoProps) {
  return (
    <svg
      viewBox="0 0 100 106"
      width={size}
      height={size}
      fill={color}
      aria-hidden="true"
      className={className}
      style={{ display: "block", flexShrink: 0 }}
    >
      <path fillRule="evenodd" d="M49 3 C73 3 92 22 92 46 C92 65 71 83 51 102 Q49 104 47 102 C27 83 6 65 6 46 C6 22 25 3 49 3 Z M26 34 C21 35 21 42 24 47 C27 52 33 53 35 48 C37 43 33 34 28 34 Z M40 23 C35 23 33 29 35 35 C36 41 41 44 45 41 C49 38 48 29 45 25 Q43 23 40 23 Z M58 23 C63 23 65 29 63 35 C62 41 57 44 53 41 C49 38 50 29 53 25 Q55 23 58 23 Z M72 34 C77 35 77 42 74 47 C71 52 65 53 63 48 C61 43 65 34 70 34 Z M49 45 C55 45 58 51 62 56 C66 61 68 66 64 69 C60 73 54 69 49 69 C44 69 38 73 34 69 C30 66 32 61 36 56 C40 51 43 45 49 45 Z" />
    </svg>
  );
}
