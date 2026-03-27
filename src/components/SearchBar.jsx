'use client';

export default function SearchBar({
  value,
  onChange,
  placeholder = 'Search menu...',
  autoFocus = false,
}) {
  return (
    <div className="relative px-4 md:px-0">
      <svg
        className="absolute left-7 md:left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-ink-400 pointer-events-none"
        fill="none"
        viewBox="0 0 24 24"
        strokeWidth={2}
        stroke="currentColor"
      >
        <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z" />
      </svg>
      <input
        type="text"
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoFocus={autoFocus}
        enterKeyHint="search"
        className="input-field !pl-10 !bg-white !border !border-ink-200/60 !shadow-card !rounded-xl"
      />
      {value && (
        <button
          onClick={() => onChange('')}
          className="absolute right-7 md:right-3.5 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-ink-200 flex items-center justify-center hover:bg-ink-300 transition-colors"
          aria-label="Clear search"
        >
          <svg className="w-3 h-3 text-ink-600" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      )}
    </div>
  );
}
