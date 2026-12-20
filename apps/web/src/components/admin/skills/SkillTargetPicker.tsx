"use client";

import { useId, useState } from "react";
import type { CatalogItem } from "@sip/shared-types";
import { Icon } from "@/components/ui/Icon";

const MAX_OPTIONS = 6;

/**
 * Chọn kỹ năng đích (đã duyệt) để gộp. Đóng: một nút hiện tên đích hoặc "Chọn đích".
 * Mở: ô tìm + tối đa 6 kết quả. Danh mục công khai chỉ có kỹ năng đã duyệt, nên không
 * chọn được đích đang chờ duyệt hay một nguồn trong cùng lượt.
 */
export function SkillTargetPicker({
  value,
  catalog,
  onChange,
  placeholder = "Chọn đích",
  label,
  disabled = false,
  required = true,
}: {
  value: CatalogItem | null;
  catalog: CatalogItem[];
  onChange: (item: CatalogItem) => void;
  placeholder?: string;
  /** Tên đọc được của ô, vd. "Kỹ năng đích cho ReactJS". */
  label: string;
  disabled?: boolean;
  /** Bắt buộc chọn (viền marigold khi trống). Ô "cùng một đích cho tất cả" để trống là bình thường. */
  required?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const listId = useId();

  const keyword = query.trim().toLowerCase();
  const options = catalog
    .filter((item) => !keyword || item.name.toLowerCase().includes(keyword))
    .slice(0, MAX_OPTIONS);

  function close() {
    setOpen(false);
    setQuery("");
  }

  if (!open) {
    return (
      <button
        type="button"
        aria-label={`${label}: ${value ? value.name : "chưa chọn"}. Bấm để đổi`}
        disabled={disabled}
        onClick={() => setOpen(true)}
        className={[
          "inline-flex h-9 w-full min-w-0 cursor-pointer items-center justify-between gap-2 rounded-lg border bg-surface-card px-3 text-left text-sm transition-colors",
          "hover:bg-surface-hover focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60",
          value ? "border-border-default text-text-strong" : required ? "border-marigold-500 text-marigold-800" : "border-border-default text-text-muted",
        ].join(" ")}
      >
        <span className="truncate">{value ? value.name : placeholder}</span>
        <Icon name="chevron-down" size={16} className="flex-none text-text-muted" />
      </button>
    );
  }

  return (
    <div
      className="relative w-full"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) close();
      }}
    >
      <input
        autoFocus
        role="combobox"
        aria-label={label}
        aria-expanded="true"
        aria-controls={listId}
        value={query}
        placeholder="Tìm kỹ năng đã duyệt"
        onChange={(event) => setQuery(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            // Không để Esc đóng cả hộp thoại.
            event.preventDefault();
            event.stopPropagation();
            close();
          }
          if (event.key === "Enter" && options[0]) {
            event.preventDefault();
            onChange(options[0]);
            close();
          }
        }}
        className="h-9 w-full rounded-lg border border-border-default bg-surface-card px-3 text-sm text-text-strong focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:outline-none"
      />
      <ul
        id={listId}
        role="listbox"
        aria-label="Kỹ năng đã duyệt"
        className="absolute top-full right-0 left-0 z-10 mt-1 grid max-h-64 overflow-auto rounded-lg border border-border-subtle bg-surface-card p-1 shadow-lg"
      >
        {options.length === 0 ? (
          <li className="px-3 py-2 text-sm text-text-muted">Không tìm thấy kỹ năng đã duyệt nào.</li>
        ) : (
          options.map((item) => (
            <li key={item.id} role="option" aria-selected={item.id === value?.id}>
              <button
                type="button"
                onClick={() => {
                  onChange(item);
                  close();
                }}
                className="w-full cursor-pointer rounded-md px-3 py-2 text-left text-sm text-text-body hover:bg-surface-hover hover:text-text-strong focus-visible:bg-surface-hover focus-visible:outline-none"
              >
                {item.name}
              </button>
            </li>
          ))
        )}
      </ul>
    </div>
  );
}
