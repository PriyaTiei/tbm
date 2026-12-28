import React, { useEffect, useMemo, useRef, useState } from "react";
import "./shadcnSelect.css";

export function ShadcnSelect({
  options = [],
  value,
  onChange,
  placeholder = "Select...",
  isMulti = false,
  isDisabled = false,
  clearable = true,
  searchable,
  clearLabel = "Remove existing selection",
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState("");
  const rootRef = useRef(null);

  const normalizedOptions = useMemo(
    () =>
      (options || []).map((opt) => ({
        value: opt.value,
        label: String(opt.label ?? opt.value ?? ""),
        key: String(opt.value),
      })),
    [options]
  );

  const selectedArray = useMemo(() => {
    if (!isMulti) return [];
    const arr = Array.isArray(value) ? value : [];
    const keySet = new Set(arr.map((v) => String(v)));
    return normalizedOptions.filter((o) => keySet.has(o.key));
  }, [isMulti, value, normalizedOptions]);

  const selectedSingle = useMemo(() => {
    if (isMulti) return null;
    if (value === undefined || value === null || value === "") return null;
    return normalizedOptions.find((o) => o.key === String(value)) || null;
  }, [isMulti, value, normalizedOptions]);

  const hasValue = isMulti ? selectedArray.length > 0 : Boolean(selectedSingle);
  const showSearch = searchable !== undefined ? searchable : normalizedOptions.length > 5;

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleOutside = (e) => {
      if (rootRef.current && !rootRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    const handleKey = (e) => {
      if (e.key === "Escape") setIsOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [isOpen]);

  const filteredOptions = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return normalizedOptions;
    return normalizedOptions.filter((o) => o.label.toLowerCase().includes(q));
  }, [normalizedOptions, search]);

  const handleClear = (e) => {
    if (e) e.stopPropagation();
    if (isDisabled) return;
    onChange?.(isMulti ? [] : "");
    setSearch("");
    setIsOpen(false);
  };

  const handleSelectOption = (opt) => {
    if (isDisabled) return;
    if (isMulti) {
      const current = Array.isArray(value) ? value : [];
      const exists = current.some((v) => String(v) === opt.key);
      const next = exists
        ? current.filter((v) => String(v) !== opt.key)
        : [...current, opt.value];
      onChange?.(next);
    } else {
      onChange?.(opt.value);
      setIsOpen(false);
      setSearch("");
    }
  };

  return (
    <div ref={rootRef} className="shadcn-select-root">
      <div
        role="combobox"
        aria-expanded={isOpen}
        aria-disabled={isDisabled}
        tabIndex={isDisabled ? -1 : 0}
        className={`shadcn-select-trigger${isOpen ? " is-open" : ""}${
          isDisabled ? " is-disabled" : ""
        }`}
        onClick={() => {
          if (!isDisabled) setIsOpen((prev) => !prev);
        }}
        onKeyDown={(e) => {
          if (!isDisabled && (e.key === "Enter" || e.key === " ")) {
            e.preventDefault();
            setIsOpen((prev) => !prev);
          }
        }}
      >
        <div className="shadcn-select-value-area">
          {isMulti ? (
            selectedArray.length > 0 ? (
              selectedArray.map((item) => (
                <span key={item.key} className="shadcn-select-tag">
                  <span>{item.label}</span>
                  {!isDisabled && (
                    <button
                      type="button"
                      className="shadcn-select-tag-remove"
                      title={`Remove ${item.label}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        const next = (Array.isArray(value) ? value : []).filter(
                          (v) => String(v) !== item.key
                        );
                        onChange?.(next);
                      }}
                    >
                      <i className="bi bi-x"></i>
                    </button>
                  )}
                </span>
              ))
            ) : (
              <span className="shadcn-select-placeholder">{placeholder}</span>
            )
          ) : selectedSingle ? (
            <span className="shadcn-select-single-label" title={selectedSingle.label}>
              {selectedSingle.label}
            </span>
          ) : (
            <span className="shadcn-select-placeholder">{placeholder}</span>
          )}
        </div>

        <div className="shadcn-select-icons">
          {clearable && hasValue && !isDisabled && (
            <button
              type="button"
              className="shadcn-select-clear-btn"
              title="Remove existing value"
              aria-label="Remove existing value"
              onClick={handleClear}
            >
              <i className="bi bi-x-lg"></i>
            </button>
          )}
          <i className="bi bi-chevron-down shadcn-select-chevron"></i>
        </div>
      </div>

      {isOpen && !isDisabled && (
        <div className="shadcn-select-popover">
          {clearable && hasValue && (
            <button
              type="button"
              className="shadcn-select-option is-clear-row"
              onClick={handleClear}
            >
              <span>
                <i className="bi bi-x-circle me-1"></i>
                {clearLabel}
              </span>
            </button>
          )}

          {showSearch && (
            <div className="shadcn-select-search-wrap">
              <i className="bi bi-search text-muted" style={{ fontSize: "0.78rem" }}></i>
              <input
                type="text"
                className="shadcn-select-search-input"
                placeholder="Search..."
                value={search}
                autoFocus
                onChange={(e) => setSearch(e.target.value)}
                onClick={(e) => e.stopPropagation()}
              />
            </div>
          )}

          <div className="shadcn-select-list">
            {filteredOptions.length > 0 ? (
              filteredOptions.map((opt) => {
                const isSelected = isMulti
                  ? selectedArray.some((s) => s.key === opt.key)
                  : selectedSingle?.key === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    className={`shadcn-select-option${isSelected ? " is-selected" : ""}`}
                    onClick={() => handleSelectOption(opt)}
                  >
                    <span>{opt.label}</span>
                    {isSelected && <i className="bi bi-check2 text-dark"></i>}
                  </button>
                );
              })
            ) : (
              <div className="text-muted small text-center py-2">No matches</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function ClearableInput({
  value,
  onChange,
  onClear,
  disabled = false,
  className = "form-control",
  ...rest
}) {
  const hasText = value !== undefined && value !== null && String(value) !== "";
  return (
    <div className="shadcn-clearable-input-wrap">
      <input
        {...rest}
        className={className}
        value={value}
        disabled={disabled}
        onChange={onChange}
      />
      {hasText && !disabled && (
        <button
          type="button"
          className="shadcn-input-clear-btn"
          title="Clear value"
          aria-label="Clear value"
          onClick={() => {
            if (typeof onClear === "function") {
              onClear();
            } else {
              onChange?.({ target: { value: "" } });
            }
          }}
        >
          <i className="bi bi-x-lg"></i>
        </button>
      )}
    </div>
  );
}

export function normalizeFreqValues(prevValues, nextValues, parseAsInt = false) {
  const arr = (Array.isArray(nextValues) ? nextValues : []).map((v) =>
    parseAsInt ? parseInt(v, 10) : v
  );
  if (arr.length <= 1) return arr;
  const prevHasAll = Array.isArray(prevValues) && prevValues.some((v) => Number(v) === 9999);
  const nextHasAll = arr.some((v) => Number(v) === 9999);
  if (!prevHasAll && nextHasAll) return [9999];
  if (prevHasAll && nextHasAll) return arr.filter((v) => Number(v) !== 9999);
  return arr;
}

export default ShadcnSelect;
