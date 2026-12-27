export function TonssProtectLogo({
  className = 'h-9 w-9',
}: {
  className?: string;
}) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      aria-label="Logo TonssProtect"
    >
      <path
        d="M32 4L56 13.5V30.5C56 45.2 45.7 56.4 32 60C18.3 56.4 8 45.2 8 30.5V13.5L32 4Z"
        fill="#0B0D12"
        stroke="#E11D48"
        strokeWidth="3.5"
        strokeLinejoin="round"
      />
      <path
        d="M32 10.5L50 17.6V30.5C50 41.8 42.1 50.6 32 53.7C21.9 50.6 14 41.8 14 30.5V17.6L32 10.5Z"
        stroke="#232836"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d="M21 22H43M32 22V42"
        stroke="#FFFFFF"
        strokeWidth="3.5"
        strokeLinecap="square"
      />
      <path
        d="M23.5 34.5C25.4 37.8 28.5 39.8 32 39.8C35.5 39.8 38.6 37.8 40.5 34.5"
        stroke="#F59E0B"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <circle cx="32" cy="31" r="3" fill="#EF4444" />
    </svg>
  );
}
