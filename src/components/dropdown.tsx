"use client";

import { Check, ChevronDown } from "lucide-react";
import { useEffect, useId, useState, type KeyboardEvent } from "react";
import styles from "./dropdown.module.css";

type Option = { value: string; label: string };

export function Dropdown({ name, label, value, options, onChange, placeholder = "Select", disabled = false }: {
  name: string;
  label: string;
  value: string;
  options: readonly Option[];
  onChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
}) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(0);
  const selected = options.findIndex((option) => option.value === value);
  const expanded = open && !disabled;

  useEffect(() => {
    if (expanded) document.getElementById(listId + "-" + highlight)?.scrollIntoView({ block: "nearest" });
  }, [expanded, highlight, listId]);

  function choose(index: number) {
    if (options[index]) onChange(options[index].value);
    setOpen(false);
  }

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === "Escape" && expanded) {
      event.preventDefault();
      setOpen(false);
      return;
    }
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (expanded) choose(highlight);
      else {
        setHighlight(Math.max(0, selected));
        setOpen(true);
      }
      return;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp" || event.key === "Home" || event.key === "End") {
      event.preventDefault();
      const last = options.length - 1;
      const current = expanded ? highlight : Math.max(0, selected);
      const next = event.key === "Home" ? 0 : event.key === "End" ? last
        : expanded ? Math.max(0, Math.min(last, current + (event.key === "ArrowDown" ? 1 : -1))) : current;
      setHighlight(next);
      setOpen(true);
      return;
    }
    if (event.key.length === 1 && !event.altKey && !event.ctrlKey && !event.metaKey) {
      const match = options.findIndex((option) => option.label.toLowerCase().startsWith(event.key.toLowerCase()));
      if (match >= 0) {
        event.preventDefault();
        setHighlight(match);
        setOpen(true);
      }
    }
  }

  return (
    <div className={styles.dropdown} onBlur={() => setOpen(false)}>
      <input type="hidden" name={name} value={value} />
      <button
        type="button"
        role="combobox"
        className={styles.trigger}
        aria-label={label}
        aria-expanded={expanded}
        aria-controls={listId}
        aria-activedescendant={expanded ? listId + "-" + highlight : undefined}
        disabled={disabled || options.length === 0}
        onKeyDown={onKeyDown}
        onClick={() => {
          if (!expanded) setHighlight(Math.max(0, selected));
          setOpen(!expanded);
        }}
      >
        <span className={selected < 0 ? styles.placeholder : undefined}>{options[selected]?.label ?? placeholder}</span>
        <ChevronDown size={15} aria-hidden="true" />
      </button>
      <ul id={listId} hidden={!expanded} role="listbox" aria-label={label} className={styles.options}>
        {options.map((option, index) => (
          <li
            id={listId + "-" + index}
            key={option.value}
            role="option"
            aria-selected={index === selected}
            data-highlighted={index === highlight}
            onMouseDown={(event) => event.preventDefault()}
            onMouseEnter={() => setHighlight(index)}
            onClick={() => choose(index)}
          >
            <span>{option.label}</span>
            {index === selected && <Check size={15} aria-hidden="true" />}
          </li>
        ))}
      </ul>
    </div>
  );
}
