import { Plus, Trash2, HelpCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox";
import type { MetadataCondition } from "@/lib/metadata-query";
import { conditionError, createCondition } from "@/lib/metadata-query";
import type { MetadataSchema } from "@/lib/metadata-schema";

// Cap how many value suggestions render into the DOM. A metadata field can have
// thousands of unique values (e.g. IDs); base-ui still filters the full list as
// the user types, but only renders up to this many at once.
const MAX_VALUE_SUGGESTIONS = 100;

interface MetadataQueryBuilderProps {
  conditions: MetadataCondition[];
  onChange: (conditions: MetadataCondition[]) => void;
  onSearch: () => void;
  schema: MetadataSchema;
}

export function MetadataQueryBuilder({
  conditions,
  onChange,
  onSearch,
  schema,
}: MetadataQueryBuilderProps) {
  function updateCondition(
    id: string,
    field: "keyPath" | "value",
    val: string,
  ) {
    onChange(
      conditions.map((c) => (c.id === id ? { ...c, [field]: val } : c)),
    );
  }

  function removeCondition(id: string) {
    const next = conditions.filter((c) => c.id !== id);
    onChange(next.length > 0 ? next : [createCondition()]);
  }

  function addCondition() {
    onChange([...conditions, createCondition()]);
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-1.5">
        <label className="text-sm font-medium">Metadata Filters</label>
        <Tooltip>
          <TooltipTrigger
            render={
              <button
                type="button"
                aria-label="Metadata filter help"
                className="inline-flex text-muted-foreground hover:text-foreground"
              >
                <HelpCircle className="size-3.5" />
              </button>
            }
          />
          <TooltipContent side="right">
            <p>
              Use dot notation for nested keys.
              <br />
              e.g. <code className="font-mono">order.status</code> matches{" "}
              <code className="font-mono">
                {"user_metadata['order']['status']"}
              </code>
              <br />
              Write a dot inside a key name as{" "}
              <code className="font-mono">{"app\\.name"}</code>.
            </p>
          </TooltipContent>
        </Tooltip>
      </div>

      <div className="space-y-1.5">
        {conditions.map((condition, idx) => (
          <ConditionRow
            key={condition.id}
            condition={condition}
            index={idx}
            showSpacer={idx === 0 && conditions.length > 1}
            keyPaths={schema.keyPaths}
            valueSuggestions={schema.valuesForKey(condition.keyPath)}
            error={conditionError(condition)}
            hint={
              schema.isUnqueryable(condition.keyPath)
                ? "Browserbase only searches text values, and this key has none in the loaded sessions."
                : null
            }
            onUpdateKeyPath={(val) =>
              updateCondition(condition.id, "keyPath", val)
            }
            onUpdateValue={(val) =>
              updateCondition(condition.id, "value", val)
            }
            onRemove={() => removeCondition(condition.id)}
            onSearch={onSearch}
          />
        ))}
      </div>

      <Button
        variant="ghost"
        size="xs"
        onClick={addCondition}
        className="text-muted-foreground"
      >
        <Plus className="size-3.5" />
        Add condition
      </Button>
    </div>
  );
}

function ConditionRow({
  condition,
  index,
  showSpacer,
  keyPaths,
  valueSuggestions,
  error,
  hint,
  onUpdateKeyPath,
  onUpdateValue,
  onRemove,
  onSearch,
}: {
  condition: MetadataCondition;
  index: number;
  showSpacer: boolean;
  keyPaths: string[];
  valueSuggestions: string[];
  error: string | null;
  hint: string | null;
  onUpdateKeyPath: (val: string) => void;
  onUpdateValue: (val: string) => void;
  onRemove: () => void;
  onSearch: () => void;
}) {
  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Enter") onSearch();
  }

  // Mirror base-ui's default case-insensitive substring filter to know how many
  // values match the current input, so we can flag when the list is truncated.
  const query = condition.value ?? "";
  const matchCount = query
    ? valueSuggestions.filter((v) => v.toLowerCase().includes(query.toLowerCase()))
        .length
    : valueSuggestions.length;
  const valuesTruncated = matchCount > MAX_VALUE_SUGGESTIONS;

  return (
    <div className="space-y-1">
      <div className="flex items-center gap-2">
        {index > 0 && (
          <span className="w-8 shrink-0 text-center text-xs font-medium text-muted-foreground">
            AND
          </span>
        )}
        {showSpacer && <span className="w-8 shrink-0" />}

        <Combobox
          items={keyPaths}
          value={condition.keyPath || null}
          onValueChange={(val) => onUpdateKeyPath(val ?? "")}
          onInputValueChange={(inputVal) => onUpdateKeyPath(inputVal)}
        >
          <ComboboxInput
            placeholder="key.path (e.g. env)"
            onKeyDown={handleKeyDown}
            className="flex-1 font-mono text-sm"
            showTrigger={keyPaths.length > 0}
          />
          {keyPaths.length > 0 && (
            <ComboboxContent>
              <ComboboxEmpty>No matching keys.</ComboboxEmpty>
              <ComboboxList>
                {(item) => (
                  <ComboboxItem key={item} value={item} className="font-mono text-sm">
                    {item}
                  </ComboboxItem>
                )}
              </ComboboxList>
            </ComboboxContent>
          )}
        </Combobox>

        <span className="shrink-0 text-xs text-muted-foreground">=</span>

        <Combobox
          items={valueSuggestions}
          limit={MAX_VALUE_SUGGESTIONS}
          value={condition.value || null}
          onValueChange={(val) => onUpdateValue(val ?? "")}
          onInputValueChange={(inputVal) => onUpdateValue(inputVal)}
        >
          <ComboboxInput
            placeholder="value"
            onKeyDown={handleKeyDown}
            className="flex-1 font-mono text-sm"
            showTrigger={valueSuggestions.length > 0}
          />
          {valueSuggestions.length > 0 && (
            <ComboboxContent>
              <ComboboxEmpty>No matching values.</ComboboxEmpty>
              <ComboboxList>
                {(item) => (
                  <ComboboxItem key={item} value={item} className="font-mono text-sm">
                    {item}
                  </ComboboxItem>
                )}
              </ComboboxList>
              {valuesTruncated && (
                <div className="border-t border-border px-2 py-1.5 text-xs text-muted-foreground">
                  Showing first {MAX_VALUE_SUGGESTIONS} of {matchCount}. Type to
                  narrow.
                </div>
              )}
            </ComboboxContent>
          )}
        </Combobox>

        <Button
          variant="ghost"
          size="icon-xs"
          onClick={onRemove}
          title="Remove condition"
        >
          <Trash2 className="size-3.5" />
        </Button>
      </div>
      {(error ?? hint) && (
        <p className={error ? "text-xs text-destructive" : "text-xs text-muted-foreground"}>
          {error ?? hint}
        </p>
      )}
    </div>
  );
}
