/** A llama made of one continuous line, like a circuit trace. */
export default function Logo({ size = 28 }) {
  return (
    <svg className="logo" width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <path
        d="M8 28.5V12.2c0-1.6.4-2.9 1.2-4.1L8.6 3.4l3.9 2.7h1.9l3.4-2.7.3 4.6c.5.7.8 1.4 1 2.2l4.4 1.9c1.3.6 2 1.6 2 2.9 0 2-1.4 3.3-3.4 3.3h-3.3c-1.2 0-1.9.7-1.9 1.9v8.3"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="15.6" cy="12.2" r="1.45" fill="currentColor" />
    </svg>
  )
}
