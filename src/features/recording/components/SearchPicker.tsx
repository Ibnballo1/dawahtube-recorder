import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Body, Btn, Muted, TextField, colors } from "@/core/ui";

export interface PickItem {
  id: string;
  label: string;
  sub?: string;
}

interface Props {
  label: string;
  selectedId: string | null;
  selectedLabel: string | null;
  search: (query: string) => PickItem[];
  onSelect: (item: PickItem | null) => void;
  emptyText: string;
}

/** Collapsed: shows the choice. Open: a search box and up to eight matches. Works fully offline from the cached lists. */
export function SearchPicker({
  label,
  selectedId,
  selectedLabel,
  search,
  onSelect,
  emptyText,
}: Props) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const results = open ? search(q) : [];

  if (!open) {
    return (
      <View style={{ gap: 6 }}>
        <Muted>{label}</Muted>
        <Body>{selectedId ? (selectedLabel ?? selectedId) : "Not chosen"}</Body>
        <View style={s.row}>
          <View style={{ flex: 1 }}>
            <Btn
              label={selectedId ? "Change" : "Choose"}
              kind="quiet"
              onPress={() => {
                setQ("");
                setOpen(true);
              }}
            />
          </View>
          {selectedId ? (
            <View style={{ flex: 1 }}>
              <Btn label="Clear" kind="quiet" onPress={() => onSelect(null)} />
            </View>
          ) : null}
        </View>
      </View>
    );
  }

  return (
    <View style={{ gap: 8 }}>
      <TextField
        label={`${label}: search`}
        value={q}
        onChangeText={setQ}
        autoCapitalize="none"
        autoFocus
        placeholder="Type a name"
      />
      {results.length === 0 ? <Muted>{emptyText}</Muted> : null}
      {results.map((r) => (
        <Pressable
          key={r.id}
          accessibilityRole="button"
          accessibilityLabel={r.label}
          onPress={() => {
            onSelect(r);
            setOpen(false);
          }}
          style={s.result}
        >
          <Text style={s.resultText}>{r.label}</Text>
          {r.sub ? <Text style={s.sub}>{r.sub}</Text> : null}
        </Pressable>
      ))}
      <Btn label="Close" kind="quiet" onPress={() => setOpen(false)} />
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: "row", gap: 8 },
  result: {
    minHeight: 52,
    justifyContent: "center",
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
  },
  resultText: { color: colors.text, fontSize: 16 },
  sub: { color: colors.muted, fontSize: 13 },
});
