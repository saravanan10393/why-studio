// What draws each control. The model writes the panel in OpenUI Lang; OpenUI's renderer
// calls these with the panel's props, and `useStateField` ties a control to the video's
// $variable it was bound to.
import { useState } from "react";
import { createLibrary, defineComponent, useIsStreaming, useStateField, useTriggerAction } from "@openuidev/react-lang";
import { buildLibrary } from "../controls.js";

function Studio({ props, renderNode }) {
  return (
    <div className="panel">
      {props.summary && <p className="panel-summary">{props.summary}</p>}
      {renderNode(props.groups)}
      {props.suggestions?.length > 0 && (
        <section className="group">
          <h3>Try next</h3>
          <div className="suggestions">{renderNode(props.suggestions)}</div>
        </section>
      )}
    </div>
  );
}

function Group({ props, renderNode }) {
  return (
    <section className="group">
      <h3>{props.title}</h3>
      {renderNode(props.controls)}
    </section>
  );
}

function Slider({ props }) {
  const field = useStateField("value", props.value);
  const value = typeof field.value === "number" ? field.value : props.min ?? 0;
  const step = props.step || 1;
  const places = String(step).split(".")[1]?.length ?? 0;
  return (
    <label className="control">
      <span className="control-head">
        <span>{props.label}</span>
        <output>
          {value.toFixed(places)}
          {props.unit ? ` ${props.unit}` : ""}
        </output>
      </span>
      <input type="range" min={props.min} max={props.max} step={step} value={value} onChange={(event) => field.setValue(Number(event.target.value))} />
    </label>
  );
}

const isHex = (value) => /^#[0-9a-f]{6}$/i.test(value ?? "");

function Color({ props }) {
  const field = useStateField("value", props.value);
  const value = String(field.value ?? "");
  // Any CSS colour: scenes use rgba() for see-through fills.
  const swatches = [...new Set([...(props.swatches ?? []), value].filter((color) => typeof color === "string" && color).map((color) => color.toLowerCase()))];
  return (
    <div className="control">
      <span className="control-head">
        <span>{props.label}</span>
        <output>{value}</output>
      </span>
      <div className="swatches">
        {swatches.map((color) => (
          <button
            key={color}
            type="button"
            className={color === value.toLowerCase() ? "swatch on" : "swatch"}
            style={{ background: color }}
            aria-label={`${props.label} ${color}`}
            onClick={() => field.setValue(color)}
          />
        ))}
        <label className="swatch custom" title="Any colour">
          <input type="color" value={isHex(value) ? value : "#ffffff"} onChange={(event) => field.setValue(event.target.value)} />
        </label>
      </div>
    </div>
  );
}

function Choice({ props }) {
  const field = useStateField("value", props.value);
  const options = [...new Set([...(props.options ?? []), field.value].filter((option) => typeof option === "string" && option))];
  return (
    <div className="control">
      <span className="control-head">
        <span>{props.label}</span>
      </span>
      <div className="choices">
        {options.map((option) => (
          <button key={option} type="button" className={option === field.value ? "choice on" : "choice"} onClick={() => field.setValue(option)}>
            {option}
          </button>
        ))}
      </div>
    </div>
  );
}

function Toggle({ props }) {
  const field = useStateField("value", props.value);
  return (
    <label className="control toggle">
      <span>{props.label}</span>
      <input type="checkbox" checked={Boolean(field.value)} onChange={(event) => field.setValue(event.target.checked)} />
    </label>
  );
}

/** Commits when the box is left or Enter is pressed: a new prompt or line can cost a new picture or recording. */
function TextInput({ props }) {
  const field = useStateField("value", props.value);
  const [draft, setDraft] = useState(null);
  const value = draft ?? String(field.value ?? "");
  const commit = () => {
    if (draft !== null && draft !== String(field.value ?? "")) field.setValue(draft);
    setDraft(null);
  };
  const shared = {
    value,
    onChange: (event) => setDraft(event.target.value),
    onBlur: commit,
    onKeyDown: (event) => {
      if (event.key === "Enter" && (!props.multiline || event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        event.currentTarget.blur();
      }
    },
  };
  return (
    <label className="control">
      <span className="control-head">
        <span>{props.label}</span>
        {draft !== null && <output>Enter to apply</output>}
      </span>
      {props.multiline ? <textarea rows={3} {...shared} /> : <input type="text" {...shared} />}
    </label>
  );
}

function Suggestion({ props }) {
  const trigger = useTriggerAction();
  const streaming = useIsStreaming();
  return (
    <button type="button" className="suggestion" disabled={streaming} title={props.instruction} onClick={() => trigger(props.instruction, undefined, {})}>
      {props.label}
    </button>
  );
}

export const library = buildLibrary({ defineComponent, createLibrary }, { Studio, Group, Slider, Color, Choice, Toggle, TextInput, Suggestion });
