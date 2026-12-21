import {it,expect} from "vitest";
import {cursor} from "../src/scene/Screens";
import {sourceRows,workNotes} from "../src/scene/desktop";

it("moves the editor caret to the next row and leaves reading screens untouched",()=>{
  let count=0;
  for(const [i,line] of sourceRows.entries()){
    expect(cursor("code",count)).toBe(i*100);
    count+=line.length;
    expect(cursor("code",count++)).toBe(i*100+line.length);
  }
  expect(cursor("code",count)).toBe(600);
  expect(cursor("code",count+14)).toBe(0);
  expect(cursor("notes",-1)).toBe(-1);
  expect(cursor("notes",5)).toBe(5);
  expect(cursor("notes",workNotes.notes.length+1)).toBe(workNotes.notes.length);
  expect(cursor("sleep",25)).toBe(-1);
});
