const http = require('http');
const fs = require('fs');
const path = require('path');
const WebSocket = require('ws');
const server = http.createServer((req,res)=>{
  let file=req.url==='/'?'/index.html':req.url.split('?')[0];
  const full=path.join(__dirname,'public',path.normalize(file).replace(/^(\.\.[/\\])+/, ''));
  fs.readFile(full,(err,data)=>{if(err){res.writeHead(404);res.end('Not found');return}
    const ext=path.extname(full);res.writeHead(200,{'Content-Type':ext==='.html'?'text/html':'application/octet-stream'});res.end(data)});
});
const wss=new WebSocket.Server({server});
const rooms=new Map();let nextId=1;
function send(ws,obj){if(ws.readyState===WebSocket.OPEN)ws.send(JSON.stringify(obj))}
function snapshot(room){return [...room.values()].map(c=>({id:c.id,name:c.name,slot:c.slot,x:c.x||0,y:c.y||0,z:c.z||4,rot:c.rot||0,dist:c.dist||0,launched:!!c.launched}))}
function broadcast(room,obj,except){for(const c of room.values())if(c.ws!==except)send(c.ws,obj)}
wss.on('connection',ws=>{
 let client=null;
 ws.on('message',raw=>{
  let m;try{m=JSON.parse(raw)}catch{return}
  if(m.type==='join'){
   const roomName=String(m.room||'RACE1').slice(0,16);let room=rooms.get(roomName);if(!room){room=new Map();rooms.set(roomName,room)}
   if(room.size>=4){send(ws,{type:'error',message:'Room full'});return}
   const id='p'+nextId++;client={id,name:String(m.name||'Driver').slice(0,16),slot:room.size,room:roomName,ws,x:(room.size-1.5)*3,y:0,z:4,dist:0,launched:false};room.set(id,client);
   send(ws,{type:'welcome',id,players:snapshot(room)});broadcast(room,{type:'joined',player:{id:client.id,name:client.name,slot:client.slot}},ws);
  } else if(client){
   const room=rooms.get(client.room);if(!room)return;
   if(m.type==='state'){for(const k of ['x','y','z','rot','dist'])if(Number.isFinite(m[k]))client[k]=m[k];client.launched=!!m.launched;broadcast(room,{type:'state',players:snapshot(room)},ws)}
   if(m.type==='launch'){client.launched=true;broadcast(room,{type:'launch',id:client.id,power:Math.max(0,Math.min(1,Number(m.power)||0)),angle:Math.max(-.75,Math.min(.75,Number(m.angle)||0))},ws)}
   if(m.type==='reset'){client.x=(client.slot-1.5)*3;client.y=0;client.z=4;client.dist=0;client.launched=false;broadcast(room,{type:'state',players:snapshot(room)})}
  }
 });
 ws.on('close',()=>{if(!client)return;let room=rooms.get(client.room);if(room){room.delete(client.id);broadcast(room,{type:'left',id:client.id});if(!room.size)rooms.delete(client.room)}});
});
const PORT=process.env.PORT||8080;
server.listen(PORT,()=>console.log(`Slingshot Rivals running at http://localhost:${PORT}`));
