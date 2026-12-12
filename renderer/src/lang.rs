//! `why-videos openui <command>`: OpenUI Lang for the video library, done by the
//! `openui-lang` crate. The director (Node) calls these instead of a JavaScript parser.
//!
//! - `prompt`: options as JSON on stdin, the system prompt on stdout.
//! - `parse`: `{source, state}` on stdin, the evaluated program on stdout.
//! - `stream`: one `{chunk, done}` per stdin line while the model writes; after each, one
//!   line on stdout with the program so far.
//! - `merge`: `{source, patch}` on stdin, the merged program on stdout.

use openui_lang::{Object, ParseResult, Parser, PromptOptions, Value, evaluate_program, generate_system_prompt, merge_statements};
use serde_json::{Value as Json, json};
use std::io::{BufRead, Read, Write};
use std::process::ExitCode;

fn stdin_json() -> Result<Json, String> {
    let mut text = String::new();
    std::io::stdin().read_to_string(&mut text).map_err(|error| error.to_string())?;
    serde_json::from_str(if text.trim().is_empty() { "{}" } else { &text }).map_err(|error| format!("stdin is not JSON: {error}"))
}

/// The program evaluated with its `$variables`: `state` replaces the defaults of the
/// variables the program declares.
fn report(result: &ParseResult, state: &Json) -> Json {
    let mut values = Object::new();
    for (name, value) in state.as_object().into_iter().flatten() {
        if result.state_declarations.contains_key(name) && !value.is_null() {
            values.insert(name.clone(), Value::from(value));
        }
    }
    let evaluated = evaluate_program(result, &values, &openui_lang::NoHost);
    let mut problems: Vec<String> = result.meta.errors.iter().map(|error| error.message.clone()).collect();
    if !result.meta.unresolved.is_empty() {
        problems.push(format!("Undefined names: {}", result.meta.unresolved.join(", ")));
    }
    if result.root.is_none() {
        problems.push("The script has no usable root = Video(...) statement.".into());
    }
    problems.extend(evaluated.errors.iter().map(|error| error.message.clone()));

    let defaults = serde_json::to_value(&result.state_declarations).unwrap_or(Json::Null);
    let mut current = defaults.clone();
    for (name, value) in values.iter() {
        current[name] = value.to_json();
    }
    let root = serde_json::to_value(&evaluated.root).unwrap_or(Json::Null);
    let scenes = root["props"]["scenes"].as_array().map_or(0, |scenes| scenes.iter().filter(|scene| !scene.is_null()).count());
    json!({ "root": root, "problems": problems, "scenes": scenes, "defaults": defaults, "values": current, "incomplete": result.meta.incomplete })
}

fn run(command: &str) -> Result<(), String> {
    let library = openui_fframes::script::library();
    let parser = Parser::new(&library.to_json_schema(), Some("Video"));
    match command {
        "prompt" => {
            let options: PromptOptions = serde_json::from_value(stdin_json()?).map_err(|error| error.to_string())?;
            print!("{}", generate_system_prompt(&library.to_spec(), &options));
        }
        "parse" => {
            let input = stdin_json()?;
            println!("{}", report(&parser.parse(input["source"].as_str().unwrap_or("")), &input["state"]));
        }
        "merge" => {
            let input = stdin_json()?;
            print!("{}", merge_statements(input["source"].as_str().unwrap_or(""), input["patch"].as_str().unwrap_or("")));
        }
        "stream" => {
            let mut stream = parser.streaming();
            let mut out = std::io::stdout().lock();
            for line in std::io::stdin().lock().lines() {
                let line = line.map_err(|error| error.to_string())?;
                let input: Json = serde_json::from_str(&line).map_err(|error| format!("a stream line is not JSON: {error}"))?;
                let result = stream.push(input["chunk"].as_str().unwrap_or(""), input["done"].as_bool().unwrap_or(false));
                writeln!(out, "{}", report(&result, &input["state"])).map_err(|error| error.to_string())?;
                out.flush().map_err(|error| error.to_string())?;
            }
        }
        other => return Err(format!("unknown command `openui {other}`: use prompt, parse, stream or merge")),
    }
    Ok(())
}

pub fn main(command: &str) -> ExitCode {
    match run(command) {
        Ok(()) => ExitCode::SUCCESS,
        Err(error) => {
            eprintln!("{error}");
            ExitCode::FAILURE
        }
    }
}
