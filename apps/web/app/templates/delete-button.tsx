"use client";

export function DeleteButton({ name }: { name: string }) {
  return (
    <button name="op" value="delete" onClick={(e) => { if (!confirm(`Xóa mẫu "${name}"?`)) e.preventDefault(); }}>Xóa</button>
  );
}
