"use client";
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { CheckIcon, ChevronDownIcon } from "@/components/ui";
import { cn } from "@/lib/cn";

export interface DropdownOption {
  value: string;
  label: string;
  /** Optional count or short note shown on the right side of the option. */
  hint?: string;
  disabled?: boolean;
}

export interface DropdownProps {
  /** Used for the trigger id when a form label points to the dropdown. */
  id?: string;
  label: string;
  value: string;
  options: readonly DropdownOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  /** Defaults to true when there are more than seven options. */
  searchable?: boolean;
  disabled?: boolean;
  /** Width and layout classes for the wrapper, for example "w-52". */
  className?: string;
  size?: "sm" | "md";
}

function filterOptions(options: readonly DropdownOption[], query: string): DropdownOption[] {
  const normalized = query.trim().toLocaleLowerCase();
  if (normalized === "") {
    return [...options];
  }
  return options.filter((option) =>
    `${option.label} ${option.hint ?? ""}`.toLocaleLowerCase().includes(normalized),
  );
}

function firstEnabledIndex(options: readonly DropdownOption[]): number {
  return options.findIndex((option) => !option.disabled);
}

function nextEnabledIndex(options: readonly DropdownOption[], start: number, step: 1 | -1): number {
  const count = options.length;
  if (count === 0) {
    return -1;
  }
  let index = start;
  for (let attempts = 0; attempts < count; attempts += 1) {
    index = (index + step + count) % count;
    if (!options[index]?.disabled) {
      return index;
    }
  }
  return -1;
}

/**
 * Custom single-choice dropdown: no native select.
 * Supports search, arrow keys, Enter, Escape, outside click and focus return.
 */
export function Dropdown({
  id,
  label,
  value,
  options,
  onChange,
  placeholder = "Select an option",
  searchable,
  disabled = false,
  className,
  size = "md",
}: DropdownProps) {
  const generatedId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const triggerId = id ?? `${generatedId}-trigger`;
  const labelId = `${generatedId}-label`;
  const listboxId = `${generatedId}-listbox`;

  const isSearchable = searchable ?? options.length > 7;
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(-1);

  const selectedOption = options.find((option) => option.value === value);
  const normalizedQuery = query.trim().toLocaleLowerCase();

  const filteredOptions = useMemo(() => {
    if (!isSearchable || normalizedQuery === "") {
      return [...options];
    }
    return filterOptions(options, normalizedQuery);
  }, [isSearchable, normalizedQuery, options]);

  const activeOption = open && activeIndex >= 0 ? filteredOptions[activeIndex] : undefined;
  const activeOptionId = activeOption ? `${generatedId}-option-${activeIndex}` : undefined;

  // Keep the highlighted option visible while moving with the arrow keys.
  useEffect(() => {
    if (!open || activeIndex < 0) {
      return;
    }
    const optionElement = document.getElementById(`${generatedId}-option-${activeIndex}`);
    if (optionElement && typeof optionElement.scrollIntoView === "function") {
      optionElement.scrollIntoView({ block: "nearest" });
    }
  }, [activeIndex, generatedId, open]);

  // Move focus to the search field when a searchable list opens.
  useEffect(() => {
    if (open && isSearchable) {
      searchRef.current?.focus();
    }
  }, [isSearchable, open]);

  // Close on a click or tap outside the dropdown.
  useEffect(() => {
    if (!open) {
      return;
    }
    const handleOutside = (event: MouseEvent | TouchEvent) => {
      const target = event.target;
      if (target instanceof Node && rootRef.current && !rootRef.current.contains(target)) {
        setOpen(false);
        setQuery("");
        setActiveIndex(-1);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("touchstart", handleOutside);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("touchstart", handleOutside);
    };
  }, [open]);

  const openMenu = () => {
    if (disabled) {
      return;
    }
    const selectedIndex = options.findIndex((option) => option.value === value && !option.disabled);
    setQuery("");
    setOpen(true);
    setActiveIndex(selectedIndex >= 0 ? selectedIndex : firstEnabledIndex(options));
  };

  const closeMenu = (restoreFocus: boolean) => {
    setOpen(false);
    setQuery("");
    setActiveIndex(-1);
    if (restoreFocus) {
      triggerRef.current?.focus();
    }
  };

  const selectOption = (option: DropdownOption) => {
    if (option.disabled) {
      return;
    }
    if (option.value !== value) {
      onChange(option.value);
    }
    closeMenu(true);
  };

  const moveActive = (step: 1 | -1) => {
    if (filteredOptions.length === 0) {
      return;
    }
    const start = activeIndex < 0 ? (step === 1 ? -1 : 0) : activeIndex;
    setActiveIndex(nextEnabledIndex(filteredOptions, start, step));
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>, source: "trigger" | "search") => {
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        if (!open) {
          openMenu();
        } else {
          moveActive(1);
        }
        break;
      case "ArrowUp":
        event.preventDefault();
        if (!open) {
          openMenu();
        } else {
          moveActive(-1);
        }
        break;
      case "Enter":
        event.preventDefault();
        if (!open) {
          openMenu();
        } else if (activeOption) {
          selectOption(activeOption);
        }
        break;
      case " ":
        if (source === "trigger") {
          event.preventDefault();
          if (!open) {
            openMenu();
          } else if (activeOption) {
            selectOption(activeOption);
          }
        }
        break;
      case "Escape":
        if (open) {
          event.preventDefault();
          event.stopPropagation();
          closeMenu(true);
        }
        break;
      case "Tab":
        if (open) {
          closeMenu(source === "search");
        }
        break;
      default:
        break;
    }
  };

  const handleQueryChange = (nextQuery: string) => {
    setQuery(nextQuery);
    setActiveIndex(firstEnabledIndex(filterOptions(options, nextQuery)));
  };

  return (
    <div ref={rootRef} className={cn("relative", className)}>
      <label
        id={labelId}
        htmlFor={triggerId}
        className="mb-1 block text-xs font-medium text-ink-muted"
      >
        {label}
      </label>

      <button
        ref={triggerRef}
        id={triggerId}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-activedescendant={activeOptionId}
        aria-label={label}
        disabled={disabled}
        onClick={() => {
          if (open) {
            closeMenu(false);
          } else {
            openMenu();
          }
        }}
        onKeyDown={(event) => handleKeyDown(event, "trigger")}
        className={cn(
          "flex w-full cursor-pointer items-center justify-between gap-2 border bg-surface text-left text-ink shadow-xs transition-colors focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-not-allowed disabled:opacity-50",
          size === "sm" ? "h-9 rounded-lg px-2.5 text-sm" : "h-10 rounded-lg px-3 text-sm",
          open ? "border-brand" : "border-line hover:border-line-strong",
        )}
      >
        <span className={cn("min-w-0 flex-1 truncate", !selectedOption && "text-ink-subtle")}>
          {selectedOption?.label ?? placeholder}
        </span>
        <ChevronDownIcon
          className={cn("size-4 text-ink-subtle transition-transform", open && "rotate-180")}
        />
      </button>

      {open ? (
        <div className="absolute top-full left-0 z-40 mt-1.5 w-full overflow-hidden rounded-xl border border-line bg-surface shadow-xl">
          {isSearchable ? (
            <div className="border-b border-line p-2">
              <input
                ref={searchRef}
                type="search"
                value={query}
                onChange={(event) => handleQueryChange(event.target.value)}
                onKeyDown={(event) => handleKeyDown(event, "search")}
                placeholder="Search..."
                aria-label={`Search ${label}`}
                aria-controls={listboxId}
                aria-activedescendant={activeOptionId}
                autoComplete="off"
                className="h-9 w-full rounded-lg border border-line bg-surface-muted px-2.5 text-sm text-ink placeholder:text-ink-subtle focus-visible:border-brand focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 focus-visible:ring-offset-background"
              />
            </div>
          ) : null}

          <ul
            id={listboxId}
            role="listbox"
            aria-labelledby={labelId}
            className="max-h-64 overflow-y-auto p-1.5"
          >
            {filteredOptions.length === 0 ? (
              <li role="presentation" className="px-2.5 py-3 text-sm text-ink-muted">
                No options found.
              </li>
            ) : (
              filteredOptions.map((option, index) => {
                const isSelected = option.value === value;
                const isActive = index === activeIndex;
                return (
                  <li
                    key={option.value}
                    id={`${generatedId}-option-${index}`}
                    role="option"
                    aria-selected={isSelected}
                    aria-disabled={option.disabled ? "true" : undefined}
                    onMouseDown={(event) => event.preventDefault()}
                    onMouseEnter={() => {
                      if (!option.disabled) {
                        setActiveIndex(index);
                      }
                    }}
                    onClick={() => selectOption(option)}
                    className={cn(
                      "flex cursor-pointer items-start justify-between gap-2 rounded-lg px-2.5 py-2 text-sm transition-colors",
                      option.disabled
                        ? "cursor-not-allowed text-ink-subtle opacity-50"
                        : isSelected
                          ? "bg-brand-soft text-brand-ink"
                          : isActive
                            ? "bg-surface-subtle text-ink"
                            : "text-ink",
                      isActive && "ring-1 ring-brand/50 ring-inset",
                    )}
                  >
                    <span className="min-w-0 flex-1 break-words">{option.label}</span>
                    <span className="flex shrink-0 items-center gap-2">
                      {option.hint ? (
                        <span className="text-xs text-ink-subtle">{option.hint}</span>
                      ) : null}
                      {isSelected ? <CheckIcon className="size-4 text-brand-ink" /> : null}
                    </span>
                  </li>
                );
              })
            )}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
