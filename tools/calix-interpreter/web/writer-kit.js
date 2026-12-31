import { trn } from "./language-ui.js";
import {
  Mark, Node, Extension, StarterKit, TextStyleKit, tableEditing,
  addColumnAfter, addRowAfter, deleteTable, deleteRow, deleteColumn, goToNextCell,
} from "./writer-engine.js";
import { makeTable } from "./writer-model.js";

export const actions = {
  insert: editor=>editor.chain().focus().insertContent(makeTable()).run(),
  row:addRowAfter,col:addColumnAfter,remove:deleteTable,dropRow:deleteRow,dropCol:deleteColumn,
};
const roles={table:"table",tableRow:"row",tableHeader:"header_cell",tableCell:"cell"};
const tableSpec=Extension.create({
  name:"gridSpec",
  extendNodeSchema(node){return roles[node.name]?{tableRole:roles[node.name]}:{}},
  addProseMirrorPlugins(){return [tableEditing()]},
  addKeyboardShortcuts(){
    const move=dir=>()=>goToNextCell(dir)(this.editor.state,this.editor.view.dispatch);
    return { Tab:move(1), "Shift-Tab":move(-1) };
  },
});
function cell(name,tag){
  return Node.create({
    name,content:"block+",isolating:true,
    addAttributes(){return {colspan:{default:1},rowspan:{default:1},colwidth:{default:null}}},
    renderHTML({node}){return [tag,{colspan:node.attrs.colspan,rowspan:node.attrs.rowspan},0]},
    parseHTML(){return [{tag}]},
  });
}
const alignValues=["left","right","center","justify"];
const layout=Extension.create({
  name:"paragraphControl",
  addGlobalAttributes(){
    return [{types:["paragraph","heading"], attributes:{
      textAlign:{ default:null, renderHTML:attr=>alignValues.includes(attr.textAlign)?{style:"text-align:"+attr.textAlign}:{} },
      lineHeight:{ default:null, renderHTML:attr=>[1,1.35,1.5,1.8,2].includes(attr.lineHeight)?{style:"line-height:"+attr.lineHeight}:{} },
    }}];
  },
});
const citation=Mark.create({
  name:"citation",inclusive:false,
  addAttributes(){return {address:{default:""},picture:{default:false}}},
  renderHTML({mark}){return ["span",{class:"source-link",title:mark.attrs.picture?trn("이미지 설명"):trn("링크 텍스트")},0]},
});
export const extensions = () => [
  StarterKit.configure({link:false,trailingNode:false}),
  TextStyleKit.configure({lineHeight:false}), layout,citation,tableSpec,
  Node.create({
    name:"table",group:"block",content:"tableRow+",isolating:true,
    parseHTML(){return [{tag:"table"}]},renderHTML(){return ["table",["tbody",0]]},
  }),
  Node.create({
    name:"tableRow",content:"(tableHeader|tableCell)+",parseHTML(){return [{tag:"tr"}]},
    renderHTML(){return ["tr",0]},
  }),
  cell("tableCell","td"),cell("tableHeader","th"),
];

export function findMatches(doc,query) {
  const found=[];
  if(!query)return found;
  doc.descendants((node,pos)=>{
    if(found.length>10000)return false;
    if(!node.isTextblock)return;
    // Preserve positions through formatting changes. A hard break is one unit.
    const text=node.textBetween(0,node.content.size,"","\n");
    let offset=0;
    while(offset<text.length) {
      const start=text.indexOf(query,offset);
      if(start===-1)break;
      offset=start+query.length;
      found.push({from:pos+1+start,to:pos+1+offset});
      if(found.length>10000)break;
    }
    return false;
  });
  return found;
}
