// Runs on the rich-text value before validation/save.
//  1. upload ids pasted as strings ("885") -> numbers (Postgres numeric ids)
//  2. drops "pendingImage" placeholders (a paste whose upload had not finished yet)
export const fixUploadIds = (node: any): any => {
  if (Array.isArray(node)) {
    return node
      .filter((child) => !(child && typeof child === 'object' && child.type === 'pendingImage'))
      .map(fixUploadIds)
  }

  if (node && typeof node === 'object') {
    if (node.type === 'upload' && typeof node.value === 'string' && /^\d+$/.test(node.value)) {
      node.value = Number(node.value)
    }
    for (const key of Object.keys(node)) {
      node[key] = fixUploadIds(node[key])
    }
  }

  return node
}

// Lexical cannot open an editor state whose root has no children
// ("Minified Lexical error #38: setEditorState: the editor state is empty").
// Step 2 above can leave the root empty (a pasted image that was still uploading was the only
// block when the draft was autosaved). Used on save (beforeValidate) so it is not stored empty,
// and on read (afterRead) so drafts that were already saved empty open again.
export const keepRootNotEmpty = (value: any): any => {
  const root = value?.root
  if (root && Array.isArray(root.children) && root.children.length === 0) {
    root.children = [
      {
        type: 'paragraph',
        version: 1,
        children: [],
        direction: null,
        format: '',
        indent: 0,
        textFormat: 0,
        textStyle: '',
      },
    ]
  }
  return value
}