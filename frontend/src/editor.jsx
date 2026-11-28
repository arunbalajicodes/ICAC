import React, {useRef} from 'react';
import {Bold, Italic, Underline, AlignLeft, AlignCenter, AlignRight, AlignJustify, Link, RemoveFormatting} from 'lucide-react';

const FONTS = ['Arial', 'Georgia', 'Times New Roman', 'Verdana', 'Tahoma', 'Trebuchet MS', 'Courier New'];
const SIZES = [['2', 'Small'], ['3', 'Normal'], ['5', 'Large'], ['6', 'Huge']];
const BUTTONS = [['bold', 'Bold (Ctrl+B)', Bold], ['italic', 'Italic (Ctrl+I)', Italic], ['underline', 'Underline (Ctrl+U)', Underline],
  ['justifyLeft', 'Align left', AlignLeft], ['justifyCenter', 'Align centre', AlignCenter], ['justifyRight', 'Align right', AlignRight], ['justifyFull', 'Justify', AlignJustify]];

// ponytail: contentEditable + execCommand is deprecated but works in every browser with no dependency; swap in an editor library if a browser drops it.
export function RichEditor({editor, disabled, onChange}) {
  const range = useRef(null);   // the dropdowns take focus, so remember what was selected
  const changed = () => { const el = editor.current, text = el.innerText.trim(); onChange({text, html:text ? el.innerHTML : ''}); };
  const keep = () => { const s = window.getSelection(); if (s.rangeCount && editor.current.contains(s.anchorNode)) range.current = s.getRangeAt(0).cloneRange(); };
  function exec(command, value) {
    editor.current.focus();
    if (range.current) { const s = window.getSelection(); s.removeAllRanges(); s.addRange(range.current); }
    document.execCommand('styleWithCSS', false, true);   // inline styles survive in mail clients
    document.execCommand(command, false, value);
    keep(); changed();
  }
  function link() {
    let url = (window.prompt('Link address (web page or email):') || '').trim();
    if (!url) return;
    if (!/^(https?:\/\/|mailto:)/i.test(url)) url = (/^[^\s/@]+@[^\s/@]+$/.test(url) ? 'mailto:' : 'https://') + url;
    if (range.current && !range.current.collapsed) return exec('createLink', url);
    const a = document.createElement('a'); a.href = url; a.textContent = url;   // nothing selected: insert the address itself
    exec('insertHTML', a.outerHTML);
  }
  const hold = e => e.preventDefault();   // keeps the text selected while a button is clicked
  return <>
    <div className="compose-tools" role="toolbar" aria-label="Formatting">
      <select aria-label="Font" disabled={disabled} value="" onChange={e => exec('fontName', e.target.value)}><option value="" disabled>Font</option>{FONTS.map(f => <option key={f}>{f}</option>)}</select>
      <select aria-label="Text size" disabled={disabled} value="" onChange={e => exec('fontSize', e.target.value)}><option value="" disabled>Size</option>{SIZES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
      {BUTTONS.map(([command, label, Icon]) => <button key={command} type="button" title={label} aria-label={label} disabled={disabled} onMouseDown={hold} onClick={() => exec(command)}><Icon size={16}/></button>)}
      <button type="button" title="Insert link" aria-label="Insert link" disabled={disabled} onMouseDown={hold} onClick={link}><Link size={16}/></button>
      <button type="button" title="Clear formatting" aria-label="Clear formatting" disabled={disabled} onMouseDown={hold} onClick={() => { exec('removeFormat'); exec('unlink'); }}><RemoveFormatting size={16}/></button>
    </div>
    <div ref={editor} className="compose-body" contentEditable={!disabled} suppressContentEditableWarning role="textbox" aria-multiline="true" aria-label="Message" data-placeholder="Type your announcement…"
      onInput={changed} onKeyUp={keep} onMouseUp={keep} onBlur={keep}
      onPaste={e => { e.preventDefault(); document.execCommand('insertText', false, e.clipboardData.getData('text/plain')); }}/>
  </>;
}
