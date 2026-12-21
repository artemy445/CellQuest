// CellQuest · the lab building, first person (three.js low-poly). Rooms on several levels, doors, light pool, shadows, positional sound.
import * as T from './three.module.min.js';
// ground mist: the scene fog also thickens close to the ground, outdoors only
T.ShaderChunk.fog_pars_vertex='#ifdef USE_FOG\n varying float vFogDepth;\n varying vec3 vFogW;\n#endif';
T.ShaderChunk.fog_vertex='#ifdef USE_FOG\n vFogDepth = - mvPosition.z;\n vFogW = ( inverse( viewMatrix ) * mvPosition ).xyz;\n#endif';
T.ShaderChunk.fog_pars_fragment='#ifdef USE_FOG\n uniform vec3 fogColor;\n varying float vFogDepth;\n varying vec3 vFogW;\n #ifdef FOG_EXP2\n  uniform float fogDensity;\n #else\n  uniform float fogNear;\n  uniform float fogFar;\n #endif\n#endif';
T.ShaderChunk.fog_fragment='#ifdef USE_FOG\n #ifdef FOG_EXP2\n  float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );\n #else\n  float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );\n #endif\n gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );\n vec2 fq = vFogW.xz;\n bool fin = ( fq.x > -9.4 && fq.x < 25.2 && fq.y > -8.8 && fq.y < 7.8 ) || ( fq.x > -5.2 && fq.x < 5.2 && fq.y > -23.2 && fq.y < -14.8 ) || vFogW.y < -1.0;\n float mg = fin ? 0.0 : exp( - max( vFogW.y, 0.0 ) * 0.85 ) * smoothstep( 3.0, 24.0, vFogDepth ) * ( 0.6 + 0.25 * sin( fq.x * 0.11 + fq.y * 0.07 ) + 0.15 * sin( fq.x * 0.37 - fq.y * 0.29 ) );\n gl_FragColor.rgb = mix( gl_FragColor.rgb, vec3( 0.085, 0.095, 0.11 ), clamp( mg, 0.0, 0.8 ) );\n#endif';
import {mergeGeometries,mergeVertices} from './BufferGeometryUtils.js?v=4';
import {RoundedBoxGeometry} from './x/RoundedBoxGeometry.js';
import {RoomEnvironment} from './x/RoomEnvironment.js';
import {EffectComposer} from './x/EffectComposer.js';
import {RenderPass} from './x/RenderPass.js';
import {UnrealBloomPass} from './x/UnrealBloomPass.js';
import {OutputPass} from './x/OutputPass.js';
import {ShaderPass} from './x/ShaderPass.js';

const EYE=1.6;
// ---------------- building layout (metres). y = floor height ----------------
// rooms: walls with openings; floors: where you can stand (slope = linear along x)
export const ROOMS={
 main:{name:'Main lab',x0:-9,x1:9,z0:-7,z1:7,y:0,h:5,mat:'tile',
  open:{n:[[-7.2,-2,1,3.6,'win'],[2,7.2,1,3.6,'win'],[-1,1,0,2.4,'door']],w:[[-4.8,4.8,.9,3.8,'win']],e:[[4.2,5.6,0,2.4,'door'],[-5.2,-4,0,2.4,'door']],s:[]}},
 clone:{name:'Cloning room',x0:9.2,x1:17,z0:-1,z1:7,y:0,h:3.1,mat:'tile',
  open:{w:[[4.2,5.6,0,2.4,'door']],e:[[.6,6.2,1,2.4,'win']],n:[],s:[]}},
 stair:{name:'Stairwell',x0:9.2,x1:16.2,z0:-7,z1:-3,y:-4,h:14.4,mat:'concrete',
  open:{w:[[-5.2,-4,0,2.4,'door'],[-5.2,-4,7.2,9.6,'door']],e:[[-4.8,-3.2,-4,-1.6,'door']],n:[[12,14,.6,3,'win'],[11,15,4.4,6,'win'],[11,15,8.2,9.8,'win']],s:[[14.8,15.8,3.6,6,'door'],[14.8,15.8,-4,-1.6,'door']]}},
 bridge:{name:'Glass bridge',x0:14.6,x1:16,z0:-3,z1:-1,y:3.6,h:2.7,mat:'tile',open:{n:[[14.8,15.8,3.6,6,'door']],s:[[14.8,15.8,3.6,6,'door']],w:[[-2.9,-1.1,3.8,6.1,'win']],e:[[-2.9,-1.1,3.8,6.1,'win']]}},
 f1c:{name:'Upper corridor',x0:9.2,x1:24.5,z0:-1,z1:1,y:3.6,h:2.8,mat:'tile',open:{n:[[9.6,14.3,4.5,5.9,'win'],[14.8,15.8,3.6,6,'door'],[16.3,18.3,4.5,5.9,'win'],[19.5,20.7,3.6,6,'door']],s:[[11,12.4,3.6,6,'door'],[15.6,16.8,3.6,6,'door'],[21,22.2,3.6,6,'door']],w:[],e:[]}},
 seq:{name:'Sequencing room',x0:9.2,x1:14,z0:1,z1:7.5,y:3.6,h:3.2,mat:'tile',open:{n:[[11,12.4,3.6,6,'door']],s:[[10,13.2,4.6,6.2,'win']],w:[],e:[]}},
 office:{name:'Bioinformatics office',x0:14,x1:18.8,z0:1,z1:7.5,y:3.6,h:2.4,mat:'tile',open:{n:[[15.6,16.8,3.6,5.8,'door']],s:[[14.8,18,4.5,5.6,'win']],w:[],e:[]}},
 micro:{name:'Microscopy',x0:18.8,x1:24.5,z0:1,z1:7.5,y:3.6,h:3.6,mat:'tile',open:{n:[[21,22.2,3.6,6,'door']],s:[],w:[],e:[]}},
 ctrl:{name:'Control room',x0:18.5,x1:24.5,z0:-6.5,z1:-1,y:3.6,h:3.4,mat:'tile',open:{s:[[19.5,20.7,3.6,6,'door']],n:[[19,24,4.4,6.4,'win']],w:[],e:[[-5.6,-2,4.4,6.2,'win']]}},
 f2l:{name:'Upper lobby',x0:3.4,x1:9.2,z0:-5.6,z1:-2.4,y:7.2,h:2.8,mat:'tile',open:{e:[[-5.2,-4,7.2,9.6,'door']],w:[[-4.6,-3.4,7.2,9.6,'door']],s:[[5.6,6.8,7.2,9.6,'door']],n:[[4.4,8.4,8.35,9.6,'win']]}},
 prod:{name:'Production hall',x0:-9,x1:3.4,z0:-7,z1:1.6,y:7.2,h:4.6,mat:'tile',open:{e:[[-4.6,-3.4,7.2,9.6,'door']],s:[[-2.6,-1.2,7.2,9.6,'door']],n:[[-8,-4.4,8.6,11,'win'],[-2,1.8,8.6,11,'win']],w:[[-5.6,0,8.6,11,'win']]}},
 prot:{name:'Protein room',x0:3.4,x1:9.2,z0:-2.4,z1:7,y:7.2,h:3.2,mat:'tile',open:{n:[[5.6,6.8,7.2,9.6,'door']],e:[[.4,5.6,8.35,9.8,'win']],s:[[4.4,8.2,8.35,9.8,'win']],w:[]}},
 instr:{name:'Instrument hall',x0:-9,x1:3.4,z0:1.6,z1:7,y:7.2,h:4.2,mat:'tile',open:{n:[[-2.6,-1.2,7.2,9.6,'door']],s:[[-8,-4.4,8.6,10.8,'win'],[-2,1,8.6,10.8,'win']],w:[[2.4,6.2,8.6,10.8,'win']],e:[]}},
 tech:{name:'Technical room',x0:9.2,x1:16.2,z0:-3,z1:4.2,y:-4,h:3,mat:'concrete',open:{n:[[14.8,15.8,-4,-1.6,'door']],s:[[10.2,11.2,-4,-1.95,'door']],w:[[2.4,3.6,-4,-1.6,'door']],e:[]}},
 anim:{name:'Animal facility',x0:.4,x1:9.2,z0:-2,z1:7,y:-4,h:2.8,mat:'tile',open:{e:[[2.4,3.6,-4,-1.6,'door']],w:[[2.4,3.6,-4,-1.6,'door']],n:[],s:[]}},
 exam:{name:'Exam hall',x0:-9,x1:.4,z0:-7,z1:7,y:-4,h:3.4,mat:'tile',open:{e:[[2.4,3.6,-4,-1.6,'door']],w:[],n:[],s:[]}},
 arch:{name:'Archive',x0:9.2,x1:16.2,z0:4.2,z1:7,y:-4,h:2.1,mat:'concrete',open:{n:[[10.2,11.2,-4,-1.95,'door']],w:[],e:[],s:[]}},
 cold:{name:'Cold room',x0:16.2,x1:23,z0:-8.5,z1:-1.5,y:-4,h:2.7,mat:'concrete',
  open:{w:[[-4.8,-3.2,-4,-1.6,'door']],n:[],e:[],s:[]}}
};
const FLOORS=[
 {x0:-9,x1:9,z0:-7,z1:7,y:0,m:'tile'},
 {x0:8.8,x1:9.4,z0:4.2,z1:5.6,y:0,m:'tile',door:'d_clone'},
 {x0:9.2,x1:17,z0:-1,z1:7,y:0,m:'tile'},
 {x0:8.8,x1:9.4,z0:-5.2,z1:-4,y:0,m:'metal'},
 {x0:9.2,x1:10.6,z0:-7,z1:-3,y:0,m:'metal'},
 {x0:10.6,x1:14.6,z0:-4.8,z1:-3.2,y:0,y2:-4,m:'metal'},
 {x0:9.2,x1:16.2,z0:-7,z1:-4.8,y:-4,m:'concrete'},{x0:9.2,x1:12.2,z0:-4.8,z1:-3,y:-4,m:'concrete'},{x0:14.6,x1:16.0,z0:-4.8,z1:-3,y:-4,m:'concrete'},
 {x0:16,x1:16.5,z0:-4.8,z1:-3.2,y:-4,m:'concrete',door:'d_cold'},
 {x0:16.5,x1:23,z0:-8.5,z1:-1.5,y:-4,m:'concrete'},
 {x0:-1,x1:1,z0:-7.4,z1:-6.9,y:0,m:'tile',door:'d_exit'},
 {x0:-14,x1:14,z0:-30,z1:-7.2,y:0,m:'grass',outside:1},
 {x0:10.6,x1:14.6,z0:-6.8,z1:-5.2,y:0,y2:3.6,m:'metal'},{x0:14.6,x1:16.08,z0:-6.88,z1:-3.12,y:3.6,m:'metal'},
 {x0:14.8,x1:15.8,z0:-3.3,z1:-2.7,y:3.6,m:'metal',door:'d_up'},{x0:14.72,x1:15.88,z0:-2.88,z1:-1.12,y:3.6,m:'tile'},{x0:14.8,x1:15.8,z0:-1.3,z1:-.7,y:3.6,m:'tile'},
 {x0:9.32,x1:24.38,z0:-.88,z1:.88,y:3.6,m:'tile'},
 {x0:11,x1:12.4,z0:.7,z1:1.3,y:3.6,m:'tile'},{x0:9.32,x1:13.88,z0:1.12,z1:7.38,y:3.6,m:'tile'},
 {x0:15.6,x1:16.8,z0:.7,z1:1.3,y:3.6,m:'tile'},{x0:14.12,x1:18.68,z0:1.12,z1:7.38,y:3.6,m:'tile'},
 {x0:21,x1:22.2,z0:.7,z1:1.3,y:3.6,m:'tile',door:'d_dark'},{x0:18.92,x1:24.38,z0:1.12,z1:7.38,y:3.6,m:'tile'},
 {x0:19.5,x1:20.7,z0:-1.3,z1:-.7,y:3.6,m:'tile'},{x0:18.62,x1:24.38,z0:-6.38,z1:-1.12,y:3.6,m:'tile'},
 {x0:10.6,x1:14.6,z0:-4.8,z1:-3.2,y:7.2,y2:3.6,m:'metal'},{x0:9.32,x1:10.6,z0:-5.6,z1:-3.12,y:7.2,m:'metal'},{x0:8.8,x1:9.4,z0:-5.2,z1:-4,y:7.2,m:'tile',door:'d_f2'},
 {x0:3.52,x1:9.08,z0:-5.48,z1:-2.52,y:7.2,m:'tile'},{x0:3.1,x1:3.7,z0:-4.6,z1:-3.4,y:7.2,m:'tile'},{x0:-8.88,x1:3.28,z0:-6.88,z1:1.48,y:7.2,m:'tile'},
 {x0:5.6,x1:6.8,z0:-2.7,z1:-2.1,y:7.2,m:'tile'},{x0:3.52,x1:9.08,z0:-2.28,z1:6.88,y:7.2,m:'tile'},
 {x0:-2.6,x1:-1.2,z0:1.3,z1:1.9,y:7.2,m:'tile',door:'d_instr'},{x0:-8.88,x1:3.28,z0:1.72,z1:6.88,y:7.2,m:'tile'},
 {x0:14.8,x1:15.8,z0:-3.3,z1:-2.7,y:-4,m:'concrete',door:'d_tech'},{x0:9.32,x1:16.08,z0:-2.88,z1:4.08,y:-4,m:'concrete'},
 {x0:10.2,x1:11.2,z0:3.9,z1:4.5,y:-4,m:'concrete',door:'d_arch'},{x0:9.32,x1:16.08,z0:4.32,z1:6.88,y:-4,m:'concrete'},
 {x0:8.8,x1:9.6,z0:2.4,z1:3.6,y:-4,m:'tile',door:'d_anim'},{x0:.52,x1:9.08,z0:-1.88,z1:6.88,y:-4,m:'tile'},{x0:.1,x1:.7,z0:2.4,z1:3.6,y:-4,m:'tile',door:'d_exam'},{x0:-8.88,x1:.28,z0:-6.88,z1:6.88,y:-4,m:'tile'},
 {x0:-4.85,x1:4.85,z0:-22.85,z1:-15.15,y:.03,m:'tile'},{x0:-.8,x1:.8,z0:-15.4,z1:-14.8,y:.03,m:'tile'}
];
const floorY=(f,x)=>f.y2==null?f.y:f.y+(f.y2-f.y)*(x-f.x0)/(f.x1-f.x0);
// doors: sliding leaves
export const DOORS={d_clone:{x:9.1,z:4.9,y:0,axis:'z',w:1.4,label:'Cloning room door'},d_cold:{x:16.2,z:-4,y:-4,axis:'z',w:1.6,label:'Cold room door'},d_exit:{x:0,z:-7.1,y:0,axis:'x',w:2,label:'Emergency exit'},d_up:{x:15.3,z:-3,y:3.6,axis:'x',w:1,label:'Floor 1 door'},d_dark:{x:21.6,z:1,y:3.6,axis:'x',w:1.2,label:'Darkroom door'},d_f2:{x:9.2,z:-4.6,y:7.2,axis:'z',w:1.2,label:'Floor 2 door'},d_instr:{x:-1.9,z:1.6,y:7.2,axis:'x',w:1.4,label:'Instrument hall door'},d_tech:{x:15.3,z:-3,y:-4,axis:'x',w:1,label:'Technical room door'},d_arch:{x:10.7,z:4.2,y:-4,axis:'x',w:1,label:'Archive door'},d_anim:{x:9.2,z:3,y:-4,axis:'z',w:1.2,label:'Animal facility door'},d_exam:{x:.4,z:3,y:-4,axis:'z',w:1.2,label:'Exam hall door'}};
// interactable places: [x,y,z,yaw,kind]  kind: flat (paper on a surface) | wall | box
export const SPOTS={
 whiteboard:[-3,1.55,6.88,Math.PI,'wall'],pinboard:[3.2,1.5,6.88,Math.PI,'wall'],bookshelf:[-7.4,1.02,6.45,0,'flat'],sink:[6.6,.93,6.35,0,'flat'],
 freezer:[8.24,1.45,-.6,-Math.PI/2,'wall'],westsill:[-8.64,.93,-2.2,0,'flat'],islandL:[-1.2,.96,-.55,0,'flat'],islandR:[1.15,.96,-.5,0,'flat'],
 rowBL:[-4.4,.93,-3.05,0,'flat'],rowBR:[4.6,.93,-3.05,0,'flat'],rowCL:[-4.4,.93,-5.65,0,'flat'],rowCR:[4.4,.93,-5.65,0,'flat'],bioreactor:[7.3,.93,3.1,0,'flat'],
 // locks and terminals in the main lab
 k_gel:[1.85,.9,.9,0,'benchlock'],k_bio:[6.98,.9,2.5,-Math.PI/2,'benchlock'],k_scope:[-6.2,.9,-2.88,0,'benchlock'],k_book:[-6.2,.9,-5.48,0,'benchlock'],
 terminal:[-7.9,.78,2.7,Math.PI/2,'terminal'],
 pad_clone:[8.86,1.35,3.85,-Math.PI/2,'pad'],pad_exit:[1.45,1.35,-6.86,0,'pad'],pad_cold:[16.06,-2.65,-5.15,-Math.PI/2,'pad'],
 // cloning room
 c_bench1:[11.2,.93,6.35,0,'flat'],c_wall:[16.88,1.5,6.5,-Math.PI/2,'wall'],c_shelf:[13.4,.93,-.4,0,'flat'],c_door:[9.32,1.5,2.6,Math.PI/2,'wall'],c_sink:[16.4,.93,1.2,0,'flat'],
 st_extract:[10.6,.93,-.35,0,'box'],st_pcr:[13.2,.93,-.35,0,'box'],st_gel:[15.6,.93,-.35,0,'box'],st_nano:[12.72,.93,6.35,Math.PI,'box'],st_clone:[14.6,.93,6.3,Math.PI,'box'],
 // stairwell and cold room
 s_landing:[9.32,1.5,-6.2,Math.PI/2,'wall'],s_bottom:[9.35,-2.5,-6,Math.PI/2,'wall'],s_under:[11.6,-3.98,-3.5,0,'floor'],
 f_door:[17.8,-2.5,-8.38,0,'wall'],f_bench:[19.4,-3.07,-1.95,0,'flat'],f_freezer:[22,-3.1,-5,-Math.PI/2,'box'],f_shelf:[20.6,-3.07,-8,0,'flat'],f_corner:[22.6,-3.98,-2,0,'floor'],
 // items
 k_breaker:[9.33,-2.65,-4.2,Math.PI/2,'lock'],
 s_quar:[-5.3,1.45,6.88,Math.PI,'wall'],s_mail:[-7.7,.002,-.8,0,'floor'],s_badge:[10.4,.002,5.75,0,'floor'],s_torn:[17.3,-3.995,-2.75,0,'floor'],
};

Object.assign(SPOTS,{q_w1:[9.8,4.5,2.3,0,'flat'],q_w2:[9.8,4.5,3.5,0,'flat'],q_w3:[9.8,4.5,4.9,0,'flat'],q_w4:[9.8,4.5,5.9,0,'flat'],q_i1:[11.2,4.5,4.1,0,'flat'],q_i2:[12.3,4.5,5.2,0,'flat'],q_s1:[10.6,4.5,6.95,0,'flat'],q_s2:[13.2,4.5,6.95,0,'flat'],q_n1:[9.9,5.1,1.13,0,'wall'],q_n2:[12.9,5.1,1.13,0,'wall'],q_e1:[13.87,5.1,5.6,-1.5708,'wall'],k_seq:[11.8,4.5,3.75,3.1416,'benchlock'],k_chip:[11.2,4.5,6.8,3.1416,'benchlock'],st_reads:[13.0,3.9,2.8,-1.5708,'box'],st_lib:[12.5,4.5,6.95,3.1416,'box'],c_seq:[10.1,4.5,6.95,0,'flat'],o_d1:[14.8,4.38,2.8,0,'flat'],o_d2:[17.95,4.38,2.8,0,'flat'],o_d3:[14.8,4.38,5.4,0,'flat'],o_d4:[17.95,4.38,5.4,0,'flat'],o_d5:[15.65,4.38,5.75,0,'flat'],o_w1:[14.13,5.0,4.2,1.5708,'wall'],o_w2:[18.67,5.0,4.2,-1.5708,'wall'],o_n1:[17.6,5.0,1.13,0,'wall'],c_off:[17.2,4.38,5.8,0,'flat'],k_office:[15.65,4.38,2.75,3.1416,'benchlock'],st_var:[17.3,4.38,3.0,3.1416,'box'],st_fold:[18.0,3.9,6.7,-1.5708,'box'],s_off2:[14.5,3.602,6.9,0,'floor'],m_w1:[19.35,4.5,2.6,0,'flat'],m_w2:[19.35,4.5,4.0,0,'flat'],m_w3:[19.35,4.5,5.4,0,'flat'],m_e1:[24.05,4.5,2.2,0,'flat'],m_e2:[24.05,4.5,3.8,0,'flat'],m_s1:[22.0,4.5,7.05,0,'flat'],m_n1:[19.8,5.1,1.13,0,'wall'],m_top:[24.0,5.351,5.85,0,'flat'],m_top2:[23.85,5.351,6.3,0,'floor'],c_mic:[23.0,4.5,7.05,0,'flat'],k_dark:[19.35,4.5,6.2,1.5708,'benchlock'],st_fret:[21.6,3.9,4.0,3.1416,'box'],k_eve:[24.05,4.5,4.6,-1.5708,'benchlock'],r_c1:[19.6,4.4,-5.45,0,'flat'],r_c2:[20.8,4.4,-5.45,0,'flat'],r_c3:[22.0,4.4,-5.45,0,'flat'],r_c4:[23.2,4.4,-5.45,0,'flat'],r_t1:[21.2,4.5,-3.2,0,'flat'],r_t2:[22.6,4.5,-3.2,0,'flat'],r_w1:[18.63,5.1,-2.2,1.5708,'wall'],r_w2:[24.37,5.1,-1.4,-1.5708,'wall'],r_s1:[22.8,5.1,-1.13,3.1416,'wall'],r_s2:[23.6,5.1,-1.13,3.1416,'wall'],r_t3:[21.9,4.5,-3.5,0,'flat'],c_ctl:[23.6,4.4,-5.4,0,'flat'],k_ctrl:[18.63,4.95,-1.6,1.5708,'lock'],st_switch:[18.75,4.5,-4.0,1.5708,'box'],k_epi:[20.2,4.4,-5.5,0,'benchlock'],st_cis:[22.6,4.4,-5.6,0,'box'],pad_arch:[24.37,4.95,-3.8,-1.5708,'pad'],st_meta:[23.9,3.9,-4.7,-1.5708,'box'],s_ctrl:[19.0,3.602,-6.0,0,'floor'],terminal2:[21.7,4.4,-5.75,0,'terminal'],h_w1:[10.6,5.1,-0.87,0,'wall'],h_w2:[14.35,5.1,0.87,3.1416,'wall'],h_w3:[13.6,5.1,0.87,3.1416,'wall'],h_w4:[23.5,5.1,-0.87,0,'wall'],s_corr:[17.2,3.602,-0.5,0,'floor'],b_t1:[15.72,4.4,-2.25,1.5708,'flat'],k_master:[15.755,4.4,-1.85,1.5708,'benchlock'],pad_up:[16.07,4.95,-3.8,-1.5708,'pad'],pad_dark:[9.33,4.95,0,1.5708,'pad']});
const Y2=7.2,B=-4,PI=Math.PI,H=Math.PI/2;
Object.assign(SPOTS,{
 // stair landing, floor 2
 n_land1:[9.75,8.75,-3.13,PI,'wall'],n_land2:[10.35,8.75,-3.13,PI,'wall'],pad_f2:[9.33,8.55,-3.7,H,'pad'],
 // lobby
 l_b1:[5.0,8.13,-5.15,0,'flat'],l_b2:[6.6,8.13,-5.25,0,'flat'],l_w1:[4.4,8.7,-2.53,PI,'wall'],s_lobby:[8.4,7.203,-3.0,0,'floor'],
 // production hall
 k_prod:[2.65,8.1,-6.35,0,'benchlock'],p_d1:[2.0,8.13,-6.45,0,'flat'],
 st_init:[-5.6,8.13,-2.3,0,'box'],st_proc:[-2.4,8.13,-2.3,0,'box'],st_ribo:[.6,8.13,-2.3,0,'box'],st_atten:[-8.55,8.5,.9,H,'box'],
 k_chap:[1.3,8.1,.85,PI,'benchlock'],k_nucl:[-6.0,8.1,.85,PI,'benchlock'],
 p_b1:[-6.8,8.13,-2.2,0,'flat'],p_b2:[-4.4,8.13,-2.2,0,'flat'],p_b3:[-3.4,8.13,-2.5,0,'flat'],p_b4:[-1.4,8.13,-2.2,0,'flat'],p_b5:[-.4,8.13,-2.5,0,'flat'],p_b6:[1.15,8.13,-2.2,0,'flat'],
 p_s1:[-8.0,8.13,.85,0,'flat'],p_s2:[-7.0,8.13,.85,0,'flat'],p_s3:[-4.6,8.13,.85,0,'flat'],p_s4:[.2,8.13,.85,0,'flat'],p_s5:[2.3,8.13,.85,0,'flat'],
 p_w1:[-6.0,8.8,1.47,PI,'wall'],p_w2:[.8,8.8,1.47,PI,'wall'],p_e1:[3.27,8.8,-1.0,-H,'wall'],p_e2:[3.27,8.8,.6,-H,'wall'],
 p_c1:[-1.95,8.405,-4.75,0,'flat'],p_pl:[-5.0,9.105,-4.75,0,'floor'],s_tank:[-8.2,9.105,-4.75,0,'floor'],c_prod:[-3.9,8.13,.85,0,'flat'],
 // protein room
 k_prot:[8.0,8.1,-1.95,0,'benchlock'],st_column:[8.6,8.13,1.0,-H,'box'],st_gel2:[6.0,8.13,2.1,0,'box'],k_west:[6.9,8.1,2.4,0,'benchlock'],k_coip:[3.85,8.1,3.0,H,'benchlock'],st_lacI:[5.0,8.13,6.6,PI,'box'],
 r_n1:[7.4,8.13,-1.95,0,'flat'],r_e1:[8.75,8.13,-.5,0,'flat'],r_e2:[8.75,8.13,2.4,0,'flat'],r_e3:[8.75,8.13,3.4,0,'flat'],r_i1:[5.7,8.13,2.4,0,'flat'],r_i2:[6.6,8.13,1.8,0,'flat'],
 r_w1:[3.85,8.13,1.8,0,'flat'],r_w2:[3.85,8.13,4.6,0,'flat'],r_s1:[6.2,8.13,6.6,0,'flat'],r_s2:[7.6,8.13,6.6,0,'flat'],r_wall:[3.53,8.9,5.2,H,'wall'],c_prot:[8.3,8.13,6.6,0,'flat'],s_prot:[4.6,7.203,-.8,0,'floor'],
 // instrument hall
 st_struct:[-.9,8.13,6.5,PI,'box'],st_ms:[2.3,8.1,3.6,-H,'box'],
 i_w1:[-6.0,8.8,1.73,0,'wall'],i_top:[-6.6,9.205,4.6,0,'floor'],i_d1:[.2,8.13,6.55,0,'flat'],i_e1:[3.27,8.8,5.4,-H,'wall'],i_c1:[-4.75,8.355,4.6,0,'flat'],c_ins:[-1.5,8.13,6.6,0,'flat'],s_ins:[-8.3,7.203,6.4,0,'floor'],
 // technical room (basement)
 pad_tech:[14.3,-2.65,-3.13,PI,'pad'],k_fork:[9.65,-3.1,-1.0,H,'benchlock'],st_proof:[12.8,-3.07,-2.55,0,'box'],st_origin:[13.5,-2.6,3.8,PI,'box'],k_repair:[12.4,-3.1,.95,0,'benchlock'],st_lox:[15.4,-3.0,0,-H,'box'],
 t_b1:[9.65,-3.07,-2.2,0,'flat'],t_b2:[9.65,-3.07,.2,0,'flat'],t_b3:[9.65,-3.07,1.2,0,'flat'],t_c1:[12.25,-3.07,-2.55,0,'flat'],t_c2:[13.35,-3.07,-2.55,0,'flat'],t_i1:[11.9,-3.07,1.1,0,'flat'],t_i2:[12.9,-3.07,.75,0,'flat'],
 t_w1:[9.33,-2.4,-1.8,H,'wall'],t_w2:[9.33,-2.4,.7,H,'wall'],t_e1:[16.07,-2.5,2.6,-H,'wall'],t_n1:[10.6,-2.5,-2.87,0,'wall'],t_n2:[11.6,-2.5,-2.87,0,'wall'],t_s1:[11.8,-2.5,4.07,PI,'wall'],t_s2:[15.2,-2.5,4.07,PI,'wall'],
 c_tec:[13.0,-3.07,1.15,0,'flat'],s_tech:[15.4,-3.997,3.6,0,'floor'],
 // archive (basement, low)
 k_silence:[13.4,-3.1,4.7,0,'benchlock'],pad_vault2:[15.5,-2.65,5.6,-H,'pad'],st_meta2:[9.8,-3.07,5.8,H,'box'],
 pad_anim:[9.33,-2.65,2.05,H,'pad'],n_exit1:[-1.5,1.45,-6.87,0,'wall'],n_exit2:[-1.5,2.05,-6.87,0,'wall'],
 // greenhouse (outside, north)
 k_gh:[-4.2,.88,-15.5,0,'benchlock'],st_trans:[-3.3,.88,-18.0,H,'box'],st_screen:[-3.3,.88,-20.5,H,'box'],st_str:[3.3,.88,-18.6,-H,'box'],k_crispr:[3.3,.88,-20.8,-H,'benchlock'],k_epist:[-1.1,.88,-21.35,0,'benchlock'],st_final:[0,.88,-21.35,0,'box'],
 g_1:[-3.0,.88,-16.9,0,'flat'],g_2:[-3.6,.88,-17.4,0,'flat'],g_3:[-3.0,.88,-19.2,0,'flat'],g_4:[-3.6,.88,-21.4,0,'flat'],g_5:[-3.0,.88,-21.8,0,'flat'],g_6:[3.0,.88,-16.9,0,'flat'],g_7:[3.6,.88,-17.6,0,'flat'],g_8:[3.0,.88,-19.6,0,'flat'],g_9:[3.6,.88,-21.6,0,'flat'],g_10:[1.1,.88,-21.35,0,'flat'],g_11:[-4.6,.88,-15.45,0,'flat'],g_12:[-1.0,.003,-16.4,0,'floor'],g_13:[1.5,.88,-21.25,0,'flat'],
 s_gh1:[2.0,.033,-19.5,0,'floor'],s_gh2:[4.5,1.455,-15.85,0,'floor'],
 // animal facility and exam hall (basement under the main lab)
 k_culture:[1.0,-3.07,.3,H,'benchlock'],st_mab:[1.4,-3.07,4.7,H,'box'],k_transf:[3.8,-3.1,2.7,0,'benchlock'],k_rnai:[5.8,-3.1,2.7,0,'benchlock'],st_models:[2.7,-3.0,-1.15,0,'box'],st_tet:[6.7,-3.0,-1.15,0,'box'],st_omics:[3.2,-2.5,6.86,PI,'box'],
 an_1:[4.6,-3.07,2.45,0,'flat'],an_2:[2.0,-2.2,-1.3,0,'wall'],an_3:[5.6,-2.3,6.87,PI,'wall'],an_4:[1.0,-3.07,1.0,0,'flat'],an_5:[1.6,-2.4,5.9,0,'wall'],an_6:[7.6,-2.2,-1.3,0,'wall'],an_7:[8.0,-2.4,6.87,PI,'wall'],s_anim:[7.8,-3.997,4.2,0,'floor'],
 st_exam:[-7.7,-3.13,0,H,'box'],s_exam:[-2.4,-3.22,4.0,0,'flat'],
 a_1:[13.95,-3.07,4.7,0,'flat'],a_2:[9.8,-3.07,5.15,0,'flat'],a_3:[9.8,-3.07,6.45,0,'flat'],a_4:[16.07,-2.7,4.9,-H,'wall'],s_arch:[12.0,-3.997,6.0,0,'floor']});
export const SOUNDS=[
 {t:'hum',x:-5.6,y:8.2,z:-5.8,f:50,v:.05,grp:'prod'},{t:'fan',x:0,y:2.5,z:-19,v:.03},{t:'drip',x:3,y:.9,z:-20,v:.06},{t:'fan',x:4,y:-2,z:2,v:.04},{t:'hum',x:1,y:-3,z:4.7,f:65,v:.03},{t:'neon',x:-4,y:-1,z:0,v:.015,flick:3},{t:'fan',x:-2,y:11,z:-3,v:.03},{t:'hum',x:-6.6,y:8.2,z:4.6,f:60,v:.035},{t:'fan',x:12.5,y:-2,z:2.4,v:.05},{t:'hum',x:13.6,y:-3,z:2.4,f:45,v:.05},{t:'drip',x:12,y:-2.4,z:5.6,v:.1},{t:'drip',x:14.5,y:-1.5,z:-1,v:.1},
 {t:'hum',x:-2,y:1,z:.3,f:55,v:.05,grp:'main'},{t:'hum',x:7.9,y:1.2,z:2.5,f:48,v:.05,grp:'main'},{t:'fan',x:0,y:4.6,z:0,v:.035},{t:'neon',x:8.2,y:2.9,z:-4.6,v:.02,flick:2},{t:'hum',x:-7.9,y:1,z:2.7,f:120,v:.015},{t:'freezer',x:8.6,y:1,z:-.6,v:.05},
 {t:'neon',x:12.8,y:3,z:3.5,v:.03,flick:3},{t:'hum',x:13.2,y:1,z:-.4,f:62,v:.05,grp:'clone'},{t:'fan',x:13,y:3,z:3,v:.03,grp:'clone'},
 {t:'wind',x:13,y:1.8,z:-7.2,v:.05},{t:'drip',x:12,y:-3.8,z:-6.6,v:.05},{t:'freezer',x:22.4,y:-3,z:-5,v:.08,grp:'cold'},{t:'fan',x:19,y:-1.5,z:-5,v:.03,grp:'cold'},
 {t:'hum',x:13.2,y:4.3,z:3,f:58,v:.05,grp:'seq'},{t:'fan',x:18.3,y:4.6,z:6.8,v:.05},{t:'hum',x:21.6,y:4.3,z:4.2,f:64,v:.04,grp:'micro'},{t:'hum',x:21.5,y:4.4,z:-5.6,f:50,v:.05,grp:'ctrl'},{t:'neon',x:16,y:6.2,z:0,v:.025,flick:2},{t:'wind',x:17.2,y:5,z:-1,v:.05},{t:'crickets',x:15.3,y:4.5,z:-2,v:.03,ref:3},
 {t:'crickets',x:-11,y:1.5,z:0,v:.035,ref:3},{t:'crickets',x:0,y:1.5,z:-10,v:.035,ref:3},{t:'crickets',x:19,y:1.5,z:4,v:.03,ref:3}];
export function start(opt){
 const host=opt.container,coarse=matchMedia('(pointer:coarse)').matches;
 const R=new T.WebGLRenderer({antialias:!coarse,powerPreference:'high-performance'});R.setPixelRatio(Math.min(devicePixelRatio,coarse?1.1:1.25));
 R.toneMapping=T.ACESFilmicToneMapping;R.toneMappingExposure=.72;R.outputColorSpace=T.SRGBColorSpace;R.shadowMap.enabled=true;R.shadowMap.type=T.PCFShadowMap;R.shadowMap.autoUpdate=false;
 host.appendChild(R.domElement);R.domElement.className='lab3d';
 const S=new T.Scene();S.background=new T.Color('#0b1230');S.fog=new T.Fog('#07090d',9,46);{const sk=new T.TextureLoader().load(new URL('../tex/sky.jpg',import.meta.url).href,t=>{t.mapping=T.EquirectangularReflectionMapping;t.colorSpace=T.SRGBColorSpace;S.background=t});S.backgroundIntensity=.32;S.backgroundRotation.y=Math.PI*.5}
 const cam=new T.PerspectiveCamera(70,1,.05,560);if(/debug/.test(location.search))globalThis.__S=S;S.add(cam);
 let px=opt.start?.x??0,pz=opt.start?.z??5.6,py=opt.start?.y??0,yaw=opt.start?.yaw??0,pitch=-.05;
 let seed=11;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
 const LDR=new T.TextureLoader(),PT=(n,srgb)=>{const t=LDR.load(new URL('../tex/'+n+'.jpg',import.meta.url).href);if(srgb)t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=8;return t},PTX=n=>{const t=PT(n+'_c',1);t.userData.nm=PT(n+'_n');return t};
 const grain=()=>grain.t||(grain.t=PTX('plas'));
 const mc={},M=(c,o={})=>{const k=c+'|'+Object.entries(o).map(([a,v])=>a+':'+(v&&v.isTexture?v.uuid:v)).join(',');if(mc[k])return mc[k];
  const plain=!o.map&&!o.transparent&&!o.side&&!o.flatShading&&!('emissive' in o);return mc[k]=new T.MeshStandardMaterial({color:c,roughness:.75,metalness:0,...(plain?{map:grain(),normalMap:grain().userData.nm,normalScale:new T.Vector2(.35,.35)}:{}),...o})};
 const solids=[];// [x0,x1,z0,z1,y0,y1]
 const solid=(x0,x1,z0,z1,y0=-9,y1=9,step=.36)=>solids.push([x0,x1,z0,z1,y0,y1,step]);
 const sh=m=>{m.castShadow=true;m.receiveShadow=true;return m};
 const boxGeo=(w,h,d)=>{const g=new T.BoxGeometry(w,h,d),uv=g.attributes.uv,U=1.6,dims=[[d,h],[d,h],[w,d],[w,d],[w,h],[w,h]];for(let f=0;f<6;f++)for(let v=0;v<4;v++){const i=f*4+v;uv.setXY(i,uv.getX(i)*dims[f][0]/U,uv.getY(i)*dims[f][1]/U)}return g};
 let ROUND=true;
 const box=(w,h,d,mat,x,y,z,par=S)=>{const mn=Math.min(w,h,d),geo=ROUND&&mn>.012?new RoundedBoxGeometry(w,h,d,mn>.15?2:1,Math.min(.03,mn*.3)):boxGeo(w,h,d);const m=sh(new T.Mesh(geo,mat));m.position.set(x,y,z);par.add(m);return m};
 const cyl=(rt,rb,h,mat,x,y,z,seg=10,par=S)=>{const m=sh(new T.Mesh(new T.CylinderGeometry(rt,rb,h,seg),mat));m.position.set(x,y,z);par.add(m);return m};
 const tex=(draw,size=256)=>{if(size===256&&draw.toString().includes('g.scale(2,2)'))size=512;const c=document.createElement('canvas');c.width=c.height=size;draw(c.getContext('2d'),size);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=4;return t};
 const speck=(g,n,s,a,cols)=>{for(let i=0;i<n;i++){g.fillStyle=cols[(Math.random()*cols.length)|0].replace('A',(Math.random()*a).toFixed(3));const r=Math.random()*3+1;g.fillRect(Math.random()*s,Math.random()*s,r,r)}};
 const wrap9=(s,x,y,r,f)=>{for(const ox of [-s,0,s])for(const oy of [-s,0,s]){const X=x+ox,Y=y+oy;if(X+r<0||X-r>s||Y+r<0||Y-r>s)continue;f(X,Y)}};
 const stain=(g,s,n,col)=>{for(let i=0;i<n;i++){const x=Math.random()*s,y=Math.random()*s,r=20+Math.random()*60;wrap9(s,x,y,r,(X,Y)=>{const gr=g.createRadialGradient(X,Y,0,X,Y,r);gr.addColorStop(0,col);gr.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=gr;g.fillRect(X-r,Y-r,r*2,r*2)})}};
 const PF=(()=>{const s=1024,R=Math.random,f={cracks:[],peels:[],chips:[],streaks:[],mott:[]};
  for(let i=0;i<11;i++){const pts=[[R()*s,R()*s]];let a=Math.PI/2+(R()-.5)*1.6;for(let k=0;k<8+R()*14;k++){a+=(R()-.5)*.9;const l=8+R()*30,p=pts[pts.length-1];pts.push([p[0]+Math.cos(a)*l,p[1]+Math.sin(a)*l])}f.cracks.push({pts,w:.8+R()*1.1});if(R()<.6){const p=pts[(pts.length*R())|0],b=[[p[0],p[1]]];let a2=a+(R()<.5?1:-1)*(.6+R()*.6);for(let k=0;k<3+R()*5;k++){a2+=(R()-.5)*.8;const q=b[b.length-1],l=6+R()*18;b.push([q[0]+Math.cos(a2)*l,q[1]+Math.sin(a2)*l])}f.cracks.push({pts:b,w:.6+R()*.6})}}
  for(let i=0;i<11;i++){const cx=R()*s,cy=R()*s,r=14+R()*55,n=16,pts=[];for(let k=0;k<n;k++){const a=k/n*6.283,rr=r*(.55+R()*.6);pts.push([cx+Math.cos(a)*rr,cy+Math.sin(a)*rr*.8])}f.peels.push({pts,cx,cy,r})}
  for(let i=0;i<220;i++)f.chips.push([R()*s,R()*s,1+R()*R()*5]);
  for(let i=0;i<14;i++)f.streaks.push([R()*s,R()*s,90+R()*320,2+R()*7,.06+R()*.12]);
  for(let i=0;i<26;i++)f.mott.push([R()*s,R()*s,60+R()*200,R()<.5]);return f})();
 const wpath=(g,s,pts,draw)=>{for(const ox of [-s,0,s])for(const oy of [-s,0,s]){g.beginPath();pts.forEach((p,k)=>k?g.lineTo(p[0]+ox,p[1]+oy):g.moveTo(p[0]+ox,p[1]+oy));draw()}};
 const TX={
  plaster:tex((g,s)=>{g.fillStyle='#e2ded4';g.fillRect(0,0,s,s);
   for(const [x,y,r,dk] of PF.mott)wrap9(s,x,y,r*1.6,(X,Y)=>{const R2=r*1.6,gr=g.createRadialGradient(X,Y,0,X,Y,R2);gr.addColorStop(0,dk?'rgba(120,108,85,.035)':'rgba(255,255,250,.035)');gr.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=gr;g.fillRect(X-R2,Y-R2,2*R2,2*R2)});
   for(let i=0;i<40;i++){const x=Math.random()*s,w=30+Math.random()*60;for(const ox of [-s,0,s]){g.fillStyle=`rgba(${Math.random()<.5?0:255},${Math.random()<.5?0:255},${Math.random()<.5?0:255},${(.003+Math.random()*.006).toFixed(3)})`;g.fillRect(x+ox,0,w,s)}}
   for(let i=0;i<90000;i++){const v=Math.random()<.5?0:255;g.fillStyle=`rgba(${v},${v},${v},${(Math.random()*.07).toFixed(3)})`;g.fillRect(Math.random()*s,Math.random()*s,1+Math.random(),1+Math.random())}
   for(let i=0;i<500;i++){g.fillStyle=`rgba(80,72,60,${(.08+Math.random()*.15).toFixed(3)})`;g.fillRect(Math.random()*s,Math.random()*s,1,1)}},1024),
  concrete:tex((g,s)=>{g.fillStyle='#a5a29b';g.fillRect(0,0,s,s);
   for(const [x,y,r,dk] of PF.mott)wrap9(s,x,y,r*1.4,(X,Y)=>{const R2=r*1.4,gr=g.createRadialGradient(X,Y,0,X,Y,R2);gr.addColorStop(0,dk?'rgba(70,66,58,.05)':'rgba(255,255,250,.04)');gr.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=gr;g.fillRect(X-R2,Y-R2,2*R2,2*R2)});
   for(let i=0;i<110000;i++){const v=Math.random()<.5?0:255;g.fillStyle=`rgba(${v},${v},${v},${(Math.random()*.09).toFixed(3)})`;g.fillRect(Math.random()*s,Math.random()*s,1+Math.random()*1.5,1+Math.random()*1.5)}
   for(let i=0;i<260;i++){const x=Math.random()*s,y=Math.random()*s,r=.6+Math.random()*1.6;g.fillStyle=`rgba(40,38,34,${(.25+Math.random()*.3).toFixed(2)})`;g.beginPath();g.arc(x,y,r,0,7);g.fill()}},1024),
  metal:tex((g,s)=>{g.fillStyle='#c3c7cc';g.fillRect(0,0,s,s);speck(g,6000,s,.07,['rgba(0,0,0,A)','rgba(255,255,255,A)']);stain(g,s,5,'rgba(70,60,45,.10)');stain(g,s,3,'rgba(255,255,255,.06)');for(let i=0;i<60;i++){g.strokeStyle=`rgba(${Math.random()<.5?40:240},${Math.random()<.5?40:240},${Math.random()<.5?40:240},${.05+Math.random()*.12})`;g.lineWidth=.5+Math.random();g.beginPath();const x=Math.random()*s,y=Math.random()*s,a=Math.random()*6.3,l=4+Math.random()*25;g.moveTo(x,y);g.lineTo(x+Math.cos(a)*l,y+Math.sin(a)*l);g.stroke()}for(let i=0;i<4;i++){const x=Math.random()*s;const gr=g.createLinearGradient(0,0,0,s);gr.addColorStop(0,'rgba(80,60,30,0)');gr.addColorStop(1,'rgba(80,60,30,.10)');g.fillStyle=gr;g.fillRect(x,s*.4,2+Math.random()*4,s*.6)}},512),
  wood:tex((g,s)=>{g.fillStyle='#a8865c';g.fillRect(0,0,s,s);for(let y=0;y<s;y+=1){g.fillStyle=`rgba(70,45,20,${.04+Math.abs(Math.sin(y*.09+Math.sin(y*.023)*4))*.14})`;g.fillRect(0,y,s,1)}for(let i=0;i<5;i++){const x=Math.random()*s,y=Math.random()*s;g.strokeStyle='rgba(60,35,15,.35)';g.beginPath();g.ellipse(x,y,14,5,0,0,7);g.stroke()}stain(g,s,3,'rgba(40,25,10,.12)')},512),
  bench:tex((g,s)=>{g.fillStyle='#efece5';g.fillRect(0,0,s,s);speck(g,1400,s,.05,['rgba(0,0,0,A)','rgba(255,255,255,A)']);stain(g,s,3,'rgba(120,110,80,.08)');g.fillStyle='rgba(60,55,45,.35)';for(const x of [0,s/2])g.fillRect(x,0,2,s);g.fillRect(0,s*.86,s,2);g.fillStyle='rgba(255,255,255,.35)';for(const x of [3,s/2+3])g.fillRect(x,0,1,s);for(let i=0;i<6;i++){g.fillStyle=`rgba(80,70,50,${Math.random()*.12})`;g.fillRect(Math.random()*s,Math.random()*s,Math.random()*30+5,1)}},512),
  top:tex((g,s)=>{g.fillStyle='#d6d1c4';g.fillRect(0,0,s,s);speck(g,4000,s,.12,['rgba(0,0,0,A)','rgba(255,255,255,A)']);stain(g,s,3,'rgba(90,80,60,.12)')}),
  tile:tex((g,s)=>{g.fillStyle='#e7e4dc';g.fillRect(0,0,s,s);speck(g,1500,s,.05,['rgba(0,0,0,A)']);stain(g,s,3,'rgba(110,100,80,.10)');g.fillStyle='#bdb7ab';g.fillRect(0,0,s,3);g.fillRect(0,0,3,s);g.fillRect(0,s/2,s,2);g.fillRect(s/2,0,2,s)}),
  ceil:tex((g,s)=>{g.fillStyle='#d4d1c9';g.fillRect(0,0,s,s);speck(g,2500,s,.05,['rgba(0,0,0,A)']);g.fillStyle='rgba(0,0,0,.18)';g.fillRect(0,0,s,2);g.fillRect(0,0,2,s);g.fillRect(0,s/2,s,2);g.fillRect(s/2,0,2,s);stain(g,s,2,'rgba(140,110,60,.14)')})};
 const nmap=(draw,size=256,str=2)=>{const c=document.createElement('canvas');c.width=c.height=size;const g=c.getContext('2d');draw(g,size);const src=g.getImageData(0,0,size,size).data,out=g.createImageData(size,size),H=(x,y)=>src[(((y+size)%size)*size+((x+size)%size))*4]/255;
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){const dx=(H(x+1,y)-H(x-1,y))*str,dy=(H(x,y+1)-H(x,y-1))*str,l=Math.hypot(dx,dy,1),i=(y*size+x)*4;out.data[i]=(-dx/l*.5+.5)*255;out.data[i+1]=(dy/l*.5+.5)*255;out.data[i+2]=(1/l*.5+.5)*255;out.data[i+3]=255}
  g.putImageData(out,0,0);const t=new T.CanvasTexture(c);t.wrapS=t.wrapT=T.RepeatWrapping;return t};
 const blur=(g,s,n,r,a)=>{for(let i=0;i<n;i++){const x=Math.random()*s,y=Math.random()*s,rr=Math.random()*r+1;const v=Math.random()<.5?0:255;wrap9(s,x,y,rr,(X,Y)=>{const gr=g.createRadialGradient(X,Y,0,X,Y,rr);gr.addColorStop(0,`rgba(${v},${v},${v},${a})`);gr.addColorStop(1,`rgba(${v},${v},${v},0)`);g.fillStyle=gr;g.fillRect(X-rr,Y-rr,rr*2,rr*2)})}};
 const NM={
  plaster:nmap((g,s)=>{g.fillStyle='#808080';g.fillRect(0,0,s,s);for(let i=0;i<90000;i++){const v=Math.random()<.5?0:255;g.fillStyle=`rgba(${v},${v},${v},${(Math.random()*.16).toFixed(3)})`;g.fillRect(Math.random()*s,Math.random()*s,1+Math.random()*2,1+Math.random()*2)}},1024,1.6),
  concrete:nmap((g,s)=>{g.fillStyle='#808080';g.fillRect(0,0,s,s);for(let i=0;i<90000;i++){const v=Math.random()<.5?0:255;g.fillStyle=`rgba(${v},${v},${v},${(Math.random()*.2).toFixed(3)})`;g.fillRect(Math.random()*s,Math.random()*s,1+Math.random()*2,1+Math.random()*2)}for(let i=0;i<260;i++){g.fillStyle='#303030';g.beginPath();g.arc(Math.random()*s,Math.random()*s,.6+Math.random()*1.6,0,7);g.fill()}},1024,1.8),
  tile:nmap((g,s)=>{g.fillStyle='#909090';g.fillRect(0,0,s,s);blur(g,s,300,5,.12);g.fillStyle='#303030';g.fillRect(0,0,s,4);g.fillRect(0,0,4,s);g.fillRect(0,s/2-2,s,4);g.fillRect(s/2-2,0,4,s)},256,3),
  metal:nmap((g,s)=>{g.fillStyle='#808080';g.fillRect(0,0,s,s);for(let i=0;i<4000;i++){g.fillStyle=`rgba(${Math.random()<.5?0:255},${Math.random()<.5?0:255},0,${Math.random()*.12})`;g.fillRect(Math.random()*s,Math.random()*s,1,1)}},256,1.5)};
 NM.wood=nmap((g,s)=>{g.fillStyle='#808080';g.fillRect(0,0,s,s);for(let y=0;y<s;y++){g.fillStyle=`rgba(${Math.random()<.5?0:255},0,0,${.08+Math.abs(Math.sin(y*.09))*.1})`;g.fillRect(0,y,s,1)}},256,2);
 NM.bench=nmap((g,s)=>{g.fillStyle='#909090';g.fillRect(0,0,s,s);blur(g,s,200,4,.08);g.fillStyle='#303030';for(const x of [0,s/2])g.fillRect(x,0,3,s);g.fillRect(0,s*.86,s,3)},256,3);
 NM.top=nmap((g,s)=>{g.fillStyle='#808080';g.fillRect(0,0,s,s);blur(g,s,1800,2,.35)},256,2);
 TX.plaster.repeat.set(.64,.64);NM.plaster.repeat.set(.64,.64);TX.plaster.anisotropy=NM.plaster.anisotropy=8;TX.concrete.repeat.set(.6,.6);NM.concrete.repeat.set(.6,.6);TX.concrete.anisotropy=NM.concrete.anisotropy=8;
 const PNG=n=>{const t=LDR.load(new URL('../tex/'+n+'.png',import.meta.url).href);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t};
 Object.assign(TX,{foliage:PTX('foliage'),bark:PTX('bark'),forest:PTX('ground'),metal:PTX('pmetal'),steel:PTX('steel'),plas2:PTX('plas2'),card:PTX('card'),fab:PTX('fab'),rub:PTX('rub')});
 const TM=(t,c,o={})=>M(c,{map:t,...(t.userData.nm?{normalMap:t.userData.nm,normalScale:new T.Vector2(.7,.7)}:{}),...(t===TX.wood?{normalMap:NM.wood,normalScale:new T.Vector2(.4,.4)}:t===TX.bench?{normalMap:NM.bench,normalScale:new T.Vector2(.6,.6)}:t===TX.top?{normalMap:NM.top,normalScale:new T.Vector2(.35,.35)}:{}),...(t===TX.plaster?{normalMap:NM.plaster,normalScale:new T.Vector2(.5,.5)}:t===TX.concrete?{normalMap:NM.concrete,normalScale:new T.Vector2(.7,.7)}:t===TX.tile?{normalMap:NM.tile,normalScale:new T.Vector2(.5,.5)}:{}),...o});
 const WHITE=TM(TX.bench,'#ffffff'),WALL=TM(TX.plaster,'#ffffff',{roughness:.9}),TOP=TM(TX.top,'#ffffff',{roughness:.45}),GREY=M('#9aa0a8',{roughness:.5,metalness:.2}),DARK=M('#6a707a',{roughness:.6}),STEEL=TM(TX.steel,'#e4e7ea',{roughness:.4,metalness:.3}),CONC=TM(TX.concrete,'#bdbab3',{roughness:.95}),CONCW=TM(TX.concrete,'#ffffff',{roughness:.95}),LEAF=mc['leafA|']=new T.MeshStandardMaterial({map:PNG('ivy'),alphaTest:.45,side:T.DoubleSide,color:'#b4c9a6',roughness:.75}),LEAF2=mc['leafB|']=new T.MeshStandardMaterial({map:LEAF.map,alphaTest:.45,side:T.DoubleSide,color:'#93ad84',roughness:.75}),LEAFM=mc['leafM|']=new T.MeshStandardMaterial({map:PNG('maple'),alphaTest:.45,side:T.DoubleSide,color:'#8c8070',roughness:.9});
 LEAF.userData.atlas=LEAF2.userData.atlas=LEAFM.userData.atlas=1;const BARKV=TM(TX.bark,'#8a8566',{roughness:.95});
 const dirtTex=(crack)=>{const c=document.createElement('canvas');c.width=c.height=512;const g=c.getContext('2d');g.fillStyle='rgba(185,195,190,.13)';g.fillRect(0,0,512,512);
  {const gr=g.createLinearGradient(0,512,0,180);gr.addColorStop(0,'rgba(80,72,55,.38)');gr.addColorStop(1,'rgba(80,72,55,0)');g.fillStyle=gr;g.fillRect(0,0,512,512)}
  for(let i=0;i<40;i++){const x=Math.random()*512,y=Math.random()*512,r=15+Math.random()*60,gr=g.createRadialGradient(x,y,0,x,y,r);gr.addColorStop(0,`rgba(150,145,130,${(.1+Math.random()*.18).toFixed(2)})`);gr.addColorStop(1,'rgba(150,145,130,0)');g.fillStyle=gr;g.fillRect(x-r,y-r,2*r,2*r)}
  for(let i=0;i<4000;i++){const v=90+Math.random()*60|0;g.fillStyle=`rgba(${v},${v-4},${v-10},${(Math.random()*.12).toFixed(3)})`;g.fillRect(Math.random()*512,Math.random()*512,1.2,1.2)}
  const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t};
 const glass=new T.MeshStandardMaterial({map:dirtTex(false),color:'#ffffff',transparent:true,opacity:1,roughness:.35,depthWrite:false,side:T.DoubleSide}),glassC=new T.MeshStandardMaterial({map:glass.map,color:'#ffffff',transparent:true,opacity:1,roughness:.12,metalness:.1,depthWrite:false,side:T.DoubleSide}),crackLine=new T.LineBasicMaterial({color:'#dfe7ea',transparent:true,opacity:.22,depthWrite:false});
 // a broken pane: real shards around an impact, each slightly tilted and pushed, a hole in the middle, bright fracture edges
 const CRK={};const shardPane=(w,h,cx,cy,cz,ry)=>{const G=new T.Group();G.position.set(cx,cy,cz);G.rotation.y=ry;S.add(G);G.userData.dyn=1;
  const iu=.25+rnd()*.5,iv=.3+rnd()*.45,m=Math.min(w,h),K=8+((rnd()*4)|0),angs=[];for(let k=0;k<K;k++)angs.push((k+rnd()*.6)/K*6.283);
  const edge=a=>{const dx=Math.cos(a)/w,dy=Math.sin(a)/h;let t=1e9;if(dx>0)t=Math.min(t,(1-iu)/dx);if(dx<0)t=Math.min(t,-iu/dx);if(dy>0)t=Math.min(t,(1-iv)/dy);if(dy<0)t=Math.min(t,-iv/dy);return [iu+dx*t,iv+dy*t]};
  const pt=(a,r)=>[iu+Math.cos(a)*r/w,iv+Math.sin(a)*r/h],r1=m*(.06+rnd()*.05),r2=m*(.22+rnd()*.12),corners=[[0,0],[1,0],[1,1],[0,1]];
  const ang=p=>{let a=Math.atan2((p[1]-iv)*h,(p[0]-iu)*w);return a<0?a+6.283:a};
  const shard=poly=>{const cu=poly.reduce((s,p)=>s+p[0],0)/poly.length,cv=poly.reduce((s,p)=>s+p[1],0)/poly.length;const sh=new T.Shape(poly.map(p=>new T.Vector2((p[0]-cu)*w,(p[1]-cv)*h)));const g=new T.ExtrudeGeometry(sh,{depth:.009,bevelEnabled:false});g.translate(0,0,-.0045);const uv=g.attributes.uv,P=g.attributes.position;for(let i=0;i<P.count;i++)uv.setXY(i,P.getX(i)/w+cu,P.getY(i)/h+cv);
   g.computeVertexNormals();const ms=new T.Mesh(g,glassC);ms.position.set((cu-.5)*w,(cv-.5)*h,(rnd()-.5)*.016);ms.rotation.set((rnd()-.5)*.07,(rnd()-.5)*.07,(rnd()-.5)*.02);G.add(ms);
   const lp=[];for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length];lp.push((a[0]-cu)*w,(a[1]-cv)*h,0,(b[0]-cu)*w,(b[1]-cv)*h,0)}const lg=new T.BufferGeometry();lg.setAttribute('position',new T.Float32BufferAttribute(lp,3));const ln=new T.LineSegments(lg,crackLine);ms.add(ln)};
  const drop=(rnd()*K)|0;
  for(let k=0;k<K;k++){const a0=angs[k],a1=k+1<K?angs[k+1]:angs[0]+6.283;
   if(k!==drop)shard([pt(a0,r1),pt(a0,r2),pt(a1,r2),pt(a1,r1)]);
   const outer=[pt(a0,r2),edge(a0)];for(const c of corners){let ca=ang(c);if(ca<a0)ca+=6.283;if(ca>a0&&ca<a1)outer.push(c)}outer.sort((p,q)=>{let A=ang(p),B=ang(q);if(A<a0-1e-6)A+=6.283;if(B<a0-1e-6)B+=6.283;return A-B});
   const poly=[pt(a0,r2),...outer.slice(1).sort((p,q)=>{let A=ang(p),B=ang(q);if(A<a0-1e-6)A+=6.283;if(B<a0-1e-6)B+=6.283;return A-B}),edge(a1),pt(a1,r2)];shard(poly)}};
 const texOf=(w,h,draw,near=true)=>{const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;if(near)t.magFilter=T.NearestFilter;return t};
 const LIVE=[];const plotDraw=(g,w,h,bg,col,ph,sd)=>{g.fillStyle=bg;g.fillRect(0,0,w,h);g.strokeStyle='rgba(255,255,255,.12)';g.lineWidth=1;const off=(ph*16)%16;for(let i=-off;i<w;i+=16){g.beginPath();g.moveTo(i,0);g.lineTo(i,h);g.stroke()}for(let j=10;j<h;j+=20){g.beginPath();g.moveTo(0,j);g.lineTo(w,j);g.stroke()}
   g.lineWidth=2.5;col.forEach((c,k)=>{g.strokeStyle=c;g.beginPath();for(let x=0;x<=w;x+=3){const u=x/w*6+ph*(1+k*.3)+sd;const y=h/2+Math.sin(u*1.7+k*2)*h*.2+Math.sin(u*4.3+k)*h*.06+Math.sin(u*11+sd)*1.5;x?g.lineTo(x,y):g.moveTo(x,y)}g.stroke()});
   g.fillStyle=col[0];g.fillRect(w-5,4,3,3)};
 const plotTex=(bg,col)=>{const sd=Math.random()*9;const t=texOf(128,80,(g,w,h)=>plotDraw(g,w,h,bg,col,0,sd),false);LIVE.push({t,g:t.image.getContext('2d'),bg,col,sd,sp:.25+Math.random()*.35});return t};
 const digTex=(txt,col)=>texOf(96,40,(g,w,h)=>{g.fillStyle='#0b1410';g.fillRect(0,0,w,h);g.fillStyle=col;g.font='bold 26px monospace';g.textAlign='center';g.textBaseline='middle';g.fillText(txt,w/2,h/2+1)});
 const signTex=(txt,bg,fg)=>texOf(256,64,(g,w,h)=>{g.fillStyle=bg;g.fillRect(0,0,w,h);g.fillStyle=fg;g.font='bold 30px sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText(txt,w/2,h/2+2)},false);
 // things that react to power: screens, neon meshes, lights
 const screens=[];const screen=(w,h,tex,x,y,z,ry,grp,par=S)=>{const mat=new T.MeshStandardMaterial({color:'#000',emissive:'#fff',emissiveMap:tex,emissiveIntensity:.05,roughness:.3});const m=new T.Mesh(new T.PlaneGeometry(w,h),mat);m.position.set(x,y,z);m.rotation.y=ry;par.add(m);screens.push([m,grp]);return m};
 const monitor=(x,y,z,ry,tex,grp)=>{const g=new T.Group();g.position.set(x,y,z);g.rotation.y=ry;S.add(g);box(.62,.4,.05,DARK,0,.32,0,g);box(.06,.14,.06,DARK,0,.06,0,g);box(.24,.02,.16,DARK,0,0,0,g);screen(.56,.34,tex,0,.32,.03,0,grp,g);return g};
 // light sources (pooled): {x,y,z,col,int,dist,grp,flick}
 const LS=[];const lamp=(x,y,z,col,int,dist,grp,flick=0)=>{const l={x,y,z,col:new T.Color(col),int,dist,grp,flick,v:0,ph:rnd()*9,mesh:null};LS.push(l);return l};
 const neonMats=[];const neon=(x,y,z,len,axis,col,grp,flick=0,int=5)=>{const mat=new T.MeshStandardMaterial({color:'#222',emissive:col,emissiveIntensity:0});const m=new T.Mesh(axis==='x'?new T.BoxGeometry(len,.05,.08):new T.BoxGeometry(.08,.05,len),mat);m.position.set(x,y,z);S.add(m);box(axis==='x'?len+.1:.16,.03,axis==='x'?.16:len+.1,M('#c9c9c9'),x,y+.04,z);const l=lamp(x,y-.25,z,col,int,7,grp,flick);l.mesh=mat;neonMats.push(l);return l};
 const pendant=(x,y,z,grp,col='#ffd7a3',flick=0,top=y+.7)=>{cyl(.008,.008,top-y+.7,DARK,x,(top+y-.7)/2,z,4);const shade=new T.Mesh(new T.ConeGeometry(.28,.22,12,1,true),M('#2d3138',{side:T.DoubleSide}));shade.position.set(x,y-.8,z);S.add(shade);const bulb=new T.Mesh(new T.SphereGeometry(.07,8,6),new T.MeshStandardMaterial({color:'#554',emissive:'#ffd59a',emissiveIntensity:0}));bulb.position.set(x,y-.86,z);S.add(bulb);const l=lamp(x,y-1.05,z,col,9,7.5,grp,flick);l.mesh=bulb.material;return l};

 // ---------------- walls with openings ----------------
 const wallBox=(x0,x1,y0,y1,z0,z1,mat)=>{if(x1-x0<.01||y1-y0<.01||z1-z0<.01)return;box(x1-x0,y1-y0,z1-z0,mat,(x0+x1)/2,(y0+y1)/2,(z0+z1)/2)};
 const aoTex=(()=>{const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d');g.fillStyle='#000';g.fillRect(0,0,64,64);g.filter='blur(7px)';g.fillStyle='#fff';g.fillRect(12,12,40,40);const t=new T.CanvasTexture(c);return t})();
 const aoGrad=(()=>{const c=document.createElement('canvas');c.width=4;c.height=64;const g=c.getContext('2d'),gr=g.createLinearGradient(0,0,0,64);gr.addColorStop(0,'#fff');gr.addColorStop(1,'#000');g.fillStyle=gr;g.fillRect(0,0,4,64);return new T.CanvasTexture(c)})();
 const AOM=mc['ao|']=new T.MeshBasicMaterial({color:'#000',alphaMap:aoTex,transparent:true,opacity:.55,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2});
 const AOW=mc['aow|']=new T.MeshBasicMaterial({color:'#000',alphaMap:aoGrad,transparent:true,opacity:.35,depthWrite:false,side:T.DoubleSide});
 const aoUnder=(x0,x1,z0,z1,y=0,pad=.22)=>{const m=new T.Mesh(new T.PlaneGeometry(x1-x0+pad*2,z1-z0+pad*2),AOM);m.rotation.x=-Math.PI/2;m.position.set((x0+x1)/2,y+.004,(z0+z1)/2);m.renderOrder=1;S.add(m)};
 const aoWall=(a0,a1,y,f,s)=>{const m=new T.Mesh(new T.PlaneGeometry(a1-a0,.45),AOW);if(s==='n'||s==='s')m.position.set((a0+a1)/2,y+.225,f);else{m.rotation.y=Math.PI/2;m.position.set(f,y+.225,(a0+a1)/2)}m.renderOrder=1;S.add(m)};
 const BASE=M('#bdb6a6',{roughness:.6}),BASEC=M('#6f6c66',{roughness:.8}),FRAME=M('#cfcac0',{roughness:.5});
 function buildRoom(r){const t=.12,y0=r.y,y1=r.y+r.h,wm=r.mat==='concrete'?CONCW:WALL;
  const side=(s,a0,a1,fixed,inward)=>{const ops=(r.open[s]||[]);
   const seg=(b0,b1,c0,c1)=>{if(c1-c0<.001)return;if(s==='n'||s==='s')wallBox(b0,b1,c0,c1,inward?fixed-t:fixed,inward?fixed:fixed+t,wm);else wallBox(inward?fixed-t:fixed,inward?fixed:fixed+t,c0,c1,b0,b1,wm);
    if(c0<=y0+.001&&c1>y0+.05&&b1-b0>.05){const f=inward?fixed-t-.015:fixed+t+.015,bb=r.mat==='concrete'?BASEC:BASE;if(s==='n'||s==='s'){wallBox(b0,b1,y0,y0+.1,f-.012,f+.012,bb);aoWall(b0,b1,y0,f+(inward?-.013:.013),s)}else{wallBox(f-.012,f+.012,y0,y0+.1,b0,b1,bb);aoWall(b0,b1,y0,f+(inward?-.013:.013),s)}}};
   const frame=(o0,o1,oy0,oy1)=>{const f=inward?fixed-t:fixed+t,fw=.07,dep=.04,FR=r.mat==='concrete'?BASEC:FRAME;if(s==='n'||s==='s'){for(const xx of [o0-fw/2,o1+fw/2])wallBox(xx-fw/2,xx+fw/2,oy0,oy1+fw,f-dep,f+dep,FR);wallBox(o0-fw,o1+fw,oy1,oy1+fw,f-dep,f+dep,FR)}else{for(const zz of [o0-fw/2,o1+fw/2])wallBox(f-dep,f+dep,oy0,oy1+fw,zz-fw/2,zz+fw/2,FR);wallBox(f-dep,f+dep,oy1,oy1+fw,o0-fw,o1+fw,FR)}};
   const xs=[...new Set([a0,a1,...ops.flatMap(o=>[o[0],o[1]])])].filter(v=>v>=a0-1e-6&&v<=a1+1e-6).sort((p,q)=>p-q);
   for(let i=0;i<xs.length-1;i++){const b0=xs[i],b1=xs[i+1];if(b1-b0<1e-4)continue;const holes=ops.filter(o=>o[0]<=b0+1e-6&&o[1]>=b1-1e-6).sort((p,q)=>p[2]-q[2]);let yy=y0;for(const h of holes){seg(b0,b1,yy,h[2]);yy=Math.max(yy,h[3])}seg(b0,b1,yy,y1)}
   for(const [o0,o1,oy0,oy1,kind] of ops){if(kind==='door')frame(o0,o1,oy0,oy1);if(kind==='win'){const gw=o1-o0,gh=oy1-oy0,c=(o0+o1)/2,cy=(oy0+oy1)/2;if(s==='n'||s==='s'){((r.name==='Sequencing room'&&s==='s'&&!CRK.seq&&(CRK.seq=1))||(r.name==='Production hall'&&s==='n'&&!CRK.prod&&(CRK.prod=1)))?shardPane(gw,gh,c,cy,fixed,0):box(gw,gh,.02,glass,c,cy,fixed);for(let q=o0+1.3;q<o1-.2;q+=1.3)box(.07,gh,.1,M('#cfd3d6',{metalness:.3}),q,cy,fixed)}else{false?shardPane(gw,gh,fixed,cy,c,Math.PI/2):box(.02,gh,gw,glass,fixed,cy,c);for(let q=o0+1.6;q<o1-.2;q+=1.6)box(.1,gh,.07,M('#cfd3d6',{metalness:.3}),fixed,cy,q)}box(s==='n'||s==='s'?gw:.3,.05,s==='n'||s==='s'?.3:gw,TOP,s==='n'||s==='s'?c:fixed+(inward?-.12:.12),oy0,s==='n'||s==='s'?fixed+(inward?-.12:.12):c)}}};
  side('n',r.x0,r.x1,r.z0,false);side('s',r.x0,r.x1,r.z1,true);side('w',r.z0,r.z1,r.x0,false);side('e',r.z0,r.z1,r.x1,true);
  const cg=new T.PlaneGeometry(r.x1-r.x0,r.z1-r.z0);{const uv=cg.attributes.uv;for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*(r.x1-r.x0)/1.2,uv.getY(i)*(r.z1-r.z0)/1.2)}const ceil=new T.Mesh(cg,r.mat==='concrete'?TM(TX.concrete,'#9a978f',{roughness:1}):TM(TX.ceil,'#ffffff',{roughness:1}));ceil.rotation.x=Math.PI/2;ceil.position.set((r.x0+r.x1)/2,y1,(r.z0+r.z1)/2);ceil.receiveShadow=true;S.add(ceil)}
 const decalTex=kind=>texOf(256,512,(g,w,h)=>{const R=Math.random;g.clearRect(0,0,w,h);
   if(kind==='run'){for(let i=0;i<5+R()*5;i++){const x=w*(.2+R()*.6),l=h*(.3+R()*.65),wd=4+R()*18,gr=g.createLinearGradient(0,0,0,l);gr.addColorStop(0,'rgba(95,78,50,.45)');gr.addColorStop(.6,'rgba(95,78,50,.22)');gr.addColorStop(1,'rgba(95,78,50,0)');g.fillStyle=gr;g.beginPath();g.moveTo(x-wd,0);g.quadraticCurveTo(x-wd*.3+(R()-.5)*20,l*.5,x,l);g.quadraticCurveTo(x+wd*.3+(R()-.5)*20,l*.5,x+wd,0);g.fill()}const gr=g.createRadialGradient(w/2,0,0,w/2,0,w*.6);gr.addColorStop(0,'rgba(80,65,40,.45)');gr.addColorStop(1,'rgba(80,65,40,0)');g.fillStyle=gr;g.fillRect(0,0,w,h*.4)}
   else if(kind==='grime'){for(let i=0;i<40;i++){const x=R()*w,y=h*(.55+R()*.45),r=20+R()*70,gr=g.createRadialGradient(x,y,0,x,y,r);gr.addColorStop(0,`rgba(${R()<.3?'55,70,45':'70,60,45'},${.12+R()*.15})`);gr.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=gr;g.fillRect(x-r,y-r,2*r,2*r)}}
   else{const cx=w/2,cy=h/2,pts=[];for(let k=0;k<22;k++){const a=k/22*6.283,r=(60+R()*40)*(.6+R()*.5);pts.push([cx+Math.cos(a)*r,cy+Math.sin(a)*r*1.6])}g.beginPath();pts.forEach((p,k)=>k?g.lineTo(...p):g.moveTo(...p));g.closePath();g.fillStyle='rgba(185,175,155,.95)';g.fill();g.strokeStyle='rgba(55,45,32,.7)';g.lineWidth=2;g.stroke();for(let i=0;i<300;i++){g.fillStyle=`rgba(90,80,60,${R()*.25})`;g.fillRect(cx+(R()-.5)*160,cy+(R()-.5)*260,2,2)}
    g.strokeStyle='rgba(240,236,226,.9)';g.lineWidth=1.5;g.beginPath();pts.forEach((p,k)=>k?g.lineTo(p[0]+2,p[1]+2):g.moveTo(p[0]+2,p[1]+2));g.closePath();g.stroke()}},false);
  const DEC={run:[decalTex('run'),decalTex('run')],grime:[decalTex('grime'),decalTex('grime')],bare:[decalTex('bare'),decalTex('bare')]};
  const decal=(r,side,along,kind,y0,h,wd)=>{const tx=DEC[kind][(Math.random()*2)|0];const m=new T.Mesh(new T.PlaneGeometry(wd,h),new T.MeshStandardMaterial({map:tx,transparent:true,depthWrite:false,roughness:.9,polygonOffset:true,polygonOffsetFactor:-3}));m.renderOrder=1;const y=y0+h/2,e=.12+.006;
   if(side==='n')m.position.set(along,y,r.z0+e);else if(side==='s'){m.position.set(along,y,r.z1-e);m.rotation.y=Math.PI}else if(side==='w'){m.position.set(r.x0+e,y,along);m.rotation.y=Math.PI/2}else{m.position.set(r.x1-e,y,along);m.rotation.y=-Math.PI/2}S.add(m)};
  const addDecals=r=>{for(const side of ['n','s','w','e']){const a0=side==='n'||side==='s'?r.x0:r.z0,a1=side==='n'||side==='s'?r.x1:r.z1,L=a1-a0;const ops=r.open[side]||[];
    for(let i=0;i<Math.max(1,Math.round(L/3));i++){const kind=['run','run','grime','grime','run','bare'][(Math.random()*6)|0],wd=kind==='grime'?1.2+Math.random()*1.4:kind==='bare'?.14+Math.random()*.14:.6+Math.random()*.9,c=a0+wd/2+.2+Math.random()*Math.max(0,L-wd-.4);
     if(ops.some(o=>c+wd/2>o[0]-.1&&c-wd/2<o[1]+.1&&(kind!=='run'||o[3]>r.h-.6||true)))continue;
     if(kind==='run'){const h=1.2+Math.random()*1.6;decal(r,side,c,kind,r.y+r.h-h,h,wd)}else if(kind==='grime')decal(r,side,c,kind,r.y+.08,.7+Math.random()*.5,wd);else decal(r,side,c,kind,r.y+.6+Math.random()*1.4,wd*1.6,wd)}}};
 ROUND=false;Object.values(ROOMS).forEach(buildRoom);Object.values(ROOMS).forEach(addDecals);for(const [z0,z1,y0] of [[-7,-5.2,0],[-5.2,-4,2.4],[-4,4.2,0],[4.2,5.6,2.4],[5.6,7,0]])wallBox(9,9.2,y0,5,z0,z1,WALL);ROUND=true;
 // floors
 const flat=(x0,x1,z0,z1,y,mat)=>{const m=new T.Mesh(new T.PlaneGeometry(x1-x0,z1-z0),mat);m.rotation.x=-Math.PI/2;m.position.set((x0+x1)/2,y,(z0+z1)/2);m.receiveShadow=true;S.add(m);return m};
 const tileMat=(w,d)=>{const t=TX.tile.clone(),n=NM.tile.clone();t.needsUpdate=n.needsUpdate=true;t.repeat.set(w/1.2,d/1.2);n.repeat.set(w/1.2,d/1.2);return new T.MeshStandardMaterial({map:t,normalMap:n,normalScale:new T.Vector2(.5,.5),roughness:.22,metalness:.05})};
 flat(-9,9,-7,7,0,tileMat(18,14));flat(9.2,17,-1,7,.002,tileMat(7.8,8));flat(9,9.2,4.2,5.6,.002,tileMat(.2,1.4));
 const cm=(w,d)=>{const t=TX.concrete.clone();t.needsUpdate=true;t.repeat.set(w/1.6,d/1.6);return new T.MeshStandardMaterial({map:t,color:'#9d9a93',roughness:.9})};
 flat(9.2,16.2,-7,-3,-3.998,cm(7,4));flat(16.2,23,-8.5,-1.5,-3.998,cm(6.8,7));
 // stairwell: metal landing, flight, rails, a moon shaft through the tall window
 const MET=TM(TX.steel,'#c4c9cf',{roughness:.45,metalness:.3});
 box(1.4,.1,4,MET,9.9,-.05,-5);box(.6,.1,1.2,MET,9.1,-.05,-4.6);
 for(let i=0;i<20;i++){const x=10.6+i*.2,y=-(i+1)*.2;box(.2,.06,1.6,MET,x+.1,y+.17,-4);box(.04,.2,1.6,M('#5b6068',{metalness:.5}),x+.2,y+.1,-4)}
 const sl=Math.atan2(4,4);for(const z of [-4.82,-3.18]){const r=box(Math.hypot(4,4),.05,.05,STEEL,12.6,-2+.95,z);r.rotation.z=-sl;for(let i=0;i<=4;i++)box(.04,.95,.04,STEEL,10.6+i,-i+.47,z)}
 
 box(2,.06,.6,MET,12.3,-4+.03,-6.6);// under-stairs junk
 for(let i=0;i<3;i++)box(.5,.4,.4,M('#a98b5e'),10.2+i*.6,-3.8,-6.6);
 // outside ground around the building + forest
 const grassT=tex((g,s)=>{g.fillStyle='#1d3322';g.fillRect(0,0,s,s);for(let i=0;i<5000;i++){const x=Math.random()*s,y=Math.random()*s,h=Math.random()*6+2;g.strokeStyle=['rgba(60,100,60,.5)','rgba(30,60,35,.6)','rgba(90,120,70,.35)','rgba(20,40,25,.5)'][i%4];g.beginPath();g.moveTo(x,y);g.lineTo(x+(Math.random()-.5)*3,y-h);g.stroke()}stain(g,s,6,'rgba(60,50,30,.25)');stain(g,s,4,'rgba(10,20,10,.3)')},512);
 const groundMat=(w,d)=>{const t=TX.forest.clone(),n=TX.forest.userData.nm.clone();t.needsUpdate=n.needsUpdate=true;t.repeat.set(w/3,d/3);n.repeat.set(w/3,d/3);return new T.MeshStandardMaterial({map:t,normalMap:n,normalScale:new T.Vector2(.8,.8),roughness:1,color:'#7f8a76'})};
 for(const [x0,x1,z0,z1] of [[-90,90,-90,-7.2],[-90,-9.2,-7.2,50],[23.2,90,-7.2,50],[-9.2,23.2,7.2,50],[17,23.2,-1,7.2],[16.2,23.2,-7.2,-1],[9.2,16.2,-3,-1]])flat(x0,x1,z0,z1,-.03,groundMat(x1-x0,z1-z0));
 const open=(x,z)=>(x>9.4&&x<16&&z>-2.85&&z<-1.15)||(x>17.3&&x<24.4&&z>-6.4&&z<7.4&&!(x<23.2&&z<-1.3));
 const busy=(x,z,m=0,small=false)=>!(small&&open(x,z))&&((x>-9.6-m&&x<9.6+m&&z>-7.6-m&&z<7.6+m)||(x>9-m&&x<17.6+m&&z>-7.6-m&&z<7.6+m)||(x>14-m&&x<25+m&&z>-7-m&&z<8+m)||(Math.abs(x)<1.6&&z<-7&&z>-30)||(x>-6.2-m&&x<6.2+m&&z>-24.2-m&&z<-13.8+m));
 {// grass tufts: one instanced draw call
  const gt=tex((g,s)=>{g.clearRect(0,0,s,s);for(let i=0;i<14;i++){const x=s/2+(Math.random()-.5)*s*.7;g.strokeStyle=['#3d6b3a','#557f45','#2e5530','#6a8f50'][i%4];g.lineWidth=3;g.beginPath();g.moveTo(x,s);g.quadraticCurveTo(x+(Math.random()-.5)*20,s*.5,x+(Math.random()-.5)*30,s*.1+Math.random()*s*.3);g.stroke()}},128);
  const geo=new T.PlaneGeometry(.5,.45);geo.translate(0,.22,0);const g2=geo.clone();g2.rotateY(Math.PI/2);const tuft=mergeGeometries([geo,g2]);
  const NI=2600,im=new T.InstancedMesh(tuft,new T.MeshStandardMaterial({map:gt,alphaTest:.4,side:T.DoubleSide,roughness:1,color:'#9fb59a'}),NI),mt=new T.Matrix4(),q=new T.Quaternion(),sc=new T.Vector3();let n=0;
  for(let i=0;i<NI*3&&n<NI;i++){const x=-40+rnd()*80,z=-45+rnd()*70;if(busy(x,z,.3,true))continue;const k=.6+rnd()*1.1;q.setFromAxisAngle(new T.Vector3(0,1,0),rnd()*6);sc.set(k,k*(.7+rnd()*.7),k);mt.compose(new T.Vector3(x,-.03,z),q,sc);im.setMatrixAt(n++,mt)}
  im.count=n;im.userData.dyn=1;S.add(im)}
 const hsh=(x,y)=>{const v=Math.sin(x*127.1+y*311.7)*43758.5453;return v-Math.floor(v)},vn=(x,y)=>{const xi=Math.floor(x),yi=Math.floor(y),xf=x-xi,yf=y-yi,u=xf*xf*(3-2*xf),v=yf*yf*(3-2*yf),a=hsh(xi,yi),b=hsh(xi+1,yi),c=hsh(xi,yi+1),d=hsh(xi+1,yi+1);return a+(b-a)*u+(c-a)*v+(a-b-c+d)*u*v};
 const FOL=TM(TX.foliage,'#52624a',{roughness:.95}),FOL2=TM(TX.foliage,'#5b5a46',{roughness:.95});FOL.userData.noShadow=FOL2.userData.noShadow=BARKV.userData.noShadow=1;
 // a leafy mass: a lumpy solid core textured with dense foliage, with real leaf cards growing out of its surface
 const blob=(cx,cy,cz,R,ry,cards,mat=FOL,det=0)=>{let g=new T.IcosahedronGeometry(1,det);g.deleteAttribute('uv');g.deleteAttribute('normal');g=mergeVertices(g);const p=g.attributes.position;
  for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i),n=.72+.55*vn(x*1.7+cx*.3,z*1.7+y*1.3+cz*.3);p.setXYZ(i,x*R*n,y*R*ry*n,z*R*n)}g.computeVertexNormals();
  {const uv=new Float32Array(p.count*2);g.setAttribute('uv',new T.BufferAttribute(uv,2))}const m=new T.Mesh(g,mat);m.position.set(cx,cy,cz);m.castShadow=false;S.add(m);
  for(let k=0;k<cards;k++){const u=rnd()*6.3,v=Math.acos(Math.min(1,2*rnd()-.6)),dx=Math.cos(u)*Math.sin(v),dy=Math.cos(v),dz=Math.sin(u)*Math.sin(v);CL.push([cx+dx*R*.92,cy+dy*R*ry*.92,cz+dz*R*.92,R*(.7+rnd()*.4),mat===FOL2?1:0,dx,dy,dz])}};
 const CL=[];for(let i=0;i<170;i++){const x=-30+rnd()*62,z=-28+rnd()*44;if(busy(x,z,1.2,true))continue;const r=.4+rnd()*.5;blob(x,r*.45,z,r,.7,Math.hypot(x-4,z)<30?3:0,i%4===0?FOL2:FOL)}
 for(let i=0;i<40;i++){const x=-30+rnd()*62,z=-28+rnd()*44;if(busy(x,z,.6))continue;const r=.12+rnd()*.3,b=new T.Mesh(new T.DodecahedronGeometry(r,0),M('#5d5f5a',{roughness:.95,flatShading:true}));b.position.set(x,r*.3,z);b.rotation.set(rnd()*3,rnd()*3,0);S.add(b)}

 for(let i=0;i<14;i++){const a=i/14*Math.PI*2+rnd()*.2,r=95+rnd()*20,h=12+rnd()*16;if(Math.sin(a)*r>15)continue;const hill=new T.Mesh(new T.ConeGeometry(30+rnd()*20,h,7),M('#0f1c18',{flatShading:true,fog:false}));hill.position.set(Math.cos(a)*r,h/2-3,Math.sin(a)*r);S.add(hill)}
 flat(-.8,.8,-30,-7.2,-.02,M('#3a3a2e',{roughness:1}));
 const trunkM=M('#3b2c22'),crowns=[M('#1f4a2b',{flatShading:true}),M('#24553a',{flatShading:true}),M('#2c5e34',{flatShading:true}),M('#1a3d27',{flatShading:true})];
 const SPR=M('#17301f',{roughness:.95});
 const limb=(a,b,r0,r1,seg=5)=>{const d=new T.Vector3().subVectors(b,a),L=d.length(),c=cyl(r1,r0,L,BARKV,(a.x+b.x)/2,(a.y+b.y)/2,(a.z+b.z)/2,seg);c.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),d.normalize());return c};
 const V3=(x,y,z)=>new T.Vector3(x,y,z);
 const tree=(x,z,s)=>{const h=(3.2+rnd()*1.8)*s,top=V3(x+(rnd()-.5)*.4*s,h,z+(rnd()-.5)*.4*s);const dist=Math.hypot(x-4,z),near=dist<42,close=dist<26;limb(V3(x,0,z),top,.22*s,.11*s,near?7:5);if(near)cyl(.26*s,.33*s,.35*s,BARKV,x,.17*s,z,7);
  const dead=rnd()<.05,nb=near?4+((rnd()*3)|0):3,ends=[];
  for(let b=0;b<nb;b++){const a=rnd()*6.3,el=.3+rnd()*.6,L=(1.2+rnd()*.8)*s,base=V3(x,h*(.5+rnd()*.4),z),end=V3(base.x+Math.cos(a)*L*Math.cos(el),base.y+Math.sin(el)*L,base.z+Math.sin(a)*L*Math.cos(el));if(near)limb(base,end,.08*s,.035*s,4);ends.push(end);
   if(dead){const a2=a+(rnd()-.5)*1.6,e2=V3(end.x+Math.cos(a2)*L*.5,end.y+L*.25,end.z+Math.sin(a2)*L*.5);limb(end,e2,.035*s,.012*s)}}
  if(dead)return;const mat=rnd()<.25?FOL2:FOL,det=close?1:0;
  for(const e of ends)blob(e.x,e.y+.2*s,e.z,(.9+rnd()*.45)*s*(near?1:1.15),.75,near?4:0,mat,det);
  blob(top.x,top.y+.55*s,top.z,(1.15+rnd()*.4)*s,.8,near?5:0,mat,det);if(near)blob(x+(rnd()-.5)*.6*s,h*.82,z+(rnd()-.5)*.6*s,(1.0+rnd()*.3)*s,.7,0,mat,0)};
 for(let i=0;i<240;i++){const a=rnd()*Math.PI*2,d=3+rnd()*18,x=8+Math.cos(a)*(20+d),z=Math.sin(a)*(13+d),sz=.9+rnd()*1.1;if(busy(x,z,1.2+3.3*sz)||z>46)continue;tree(x,z,sz)}
 for(let i=0;i<320;i++){const r0=rnd();let x,z;if(r0<.45){x=(rnd()-.5)*70;z=-9-rnd()*35;if((Math.abs(x)<1.8&&z>-24)||busy(x,z,2.2))continue}else if(r0<.8){x=-12-rnd()*30;z=(rnd()-.5)*60}else{x=19+rnd()*25;z=1+rnd()*30;if(x<20||(x<27&&z<10))continue}const sz=1.0+rnd()*1.0;if(z>46||busy(x,z,1.2+3.3*sz))continue;tree(x,z,sz)}
 const moon={position:new T.Vector3(-38,26,-62)};
 // ---- leaf-card crowns and bushes: one instanced draw call per leaf colour, swaying slightly in the wind ----
 const WIND={value:0};
 {const geo=new T.PlaneGeometry(1,1);const mk=(map,col)=>{const m=new T.MeshStandardMaterial({map,alphaTest:.5,side:T.DoubleSide,color:col,roughness:.9});m.onBeforeCompile=sh=>{sh.uniforms.uWind=WIND;sh.vertexShader='uniform float uWind;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n#ifdef USE_INSTANCING\n float ph=instanceMatrix[3].x*.37+instanceMatrix[3].z*.29;transformed.x+=sin(uWind*1.3+ph)*.05;transformed.z+=cos(uWind*1.1+ph)*.05;\n#endif')};return m};
  const mats=[mk(PNG('cluster_g'),'#56694d'),mk(PNG('cluster_m'),'#5c574c')],q=new T.Quaternion(),e=new T.Euler(),mt=new T.Matrix4(),v=new T.Vector3(),sc=new T.Vector3();
  globalThis.__CLF=()=>{for(let k=0;k<2;k++)for(let qd=0;qd<9;qd++){const set=CL.filter(c=>c[4]===k&&(Math.min(2,Math.max(0,Math.floor((c[0]+20)/25)))*3+Math.min(2,Math.max(0,Math.floor((c[2]+20)/22))))===qd);if(!set.length)continue;const im=new T.InstancedMesh(geo,mats[k],set.length);set.forEach((c,i)=>{if(c.length>5){q.setFromUnitVectors(V3(0,0,1),V3(c[5],c[6]+.35,c[7]).normalize());e.set((rnd()-.5)*.7,(rnd()-.5)*.7,rnd()*6.3);q.multiply(new T.Quaternion().setFromEuler(e))}else{e.set(rnd()*6.3,rnd()*6.3,rnd()*6.3);q.setFromEuler(e)}sc.set(c[3],c[3],c[3]);mt.compose(v.set(c[0],c[1],c[2]),q,sc);im.setMatrixAt(i,mt)});im.userData.dyn=1;im.computeBoundingSphere();S.add(im)}};globalThis.__CLF();delete globalThis.__CLF}
 // ---- Lake Geneva to the south, the Alps behind it, lights on the far shore ----
 {const lake=new T.Mesh(new T.PlaneGeometry(560,200),new T.MeshStandardMaterial({color:'#04080d',roughness:.18,metalness:.5,fog:false}));lake.rotation.x=-Math.PI/2;lake.position.set(0,-.4,150);lake.userData.dyn=1;S.add(lake);

  const shore=new T.Mesh(new T.PlaneGeometry(560,6),M('#151a14',{roughness:1}));shore.rotation.x=-Math.PI/2;shore.position.set(0,-.2,51);S.add(shore);
  {const G=new T.PlaneGeometry(1100,300,220,70);G.rotateX(-Math.PI/2);const p=G.attributes.position,col=new Float32Array(p.count*3);
   const rid=(x,y)=>{let v=0,a=1,f=1,t=0;for(let o=0;o<6;o++){let n=1-Math.abs(vn(x*f,y*f)*2-1);n*=n;v+=n*a;t+=a;a*=.5;f*=2.07}return v/t};
   for(let i=0;i<p.count;i++){const x=p.getX(i),zl=p.getZ(i),z=zl+360,d=z-215;const base=Math.min(1,Math.max(0,d/70));const mass=.35+.65*vn(x/260+3,z/260);
    let h=base*base*(6+58*mass*rid(x/70,z/70))+Math.max(0,d)*.02;if(d<0)h=-3;p.setY(i,h)}
   G.computeVertexNormals();const N=G.attributes.normal;
   for(let i=0;i<p.count;i++){const x=p.getX(i),h=p.getY(i),z=p.getZ(i)+360,ny=N.getY(i);const sl=34+8*vn(x/25,z/25);const snow=h>sl&&ny>.55?Math.min(1,(h-sl)/5)*Math.min(1,(ny-.55)*4):0;
    const k=.75+.5*vn(x/6,z/6);let r=.11*k,g=.115*k,b=.13*k;if(h<14){r=.03;g=.04;b=.035}r+=snow*(.62-r);g+=snow*(.66-g);b+=snow*(.76-b);const fd=Math.min(1,Math.max(0,(z-230)/260))*.45;r+=(.09-r)*fd;g+=(.1-g)*fd;b+=(.12-b)*fd;col.set([r,g,b],i*3)}
   G.setAttribute('color',new T.BufferAttribute(col,3));const mt=new T.Mesh(G,new T.MeshStandardMaterial({vertexColors:true,roughness:1,fog:false}));mt.position.set(0,-.5,360);mt.userData.dyn=1;S.add(mt)}
  const lp=[];for(let i=0;i<34;i++){const x=(rnd()-.5)*380,z=236+rnd()*12;lp.push(x,-.2+rnd()*(rnd()<.15?10:1.5),z)}const lg=new T.BufferGeometry();lg.setAttribute('position',new T.Float32BufferAttribute(lp,3));const pts=new T.Points(lg,new T.PointsMaterial({color:'#e8b878',size:.8,sizeAttenuation:true,fog:false,transparent:true,opacity:.45}));pts.userData.dyn=1;S.add(pts);
moon.position.set(-12,70,255)};

 const MIST=[];{const mt=new T.CanvasTexture((()=>{const c=document.createElement('canvas');c.width=c.height=256;const g=c.getContext('2d');for(let i=0;i<70;i++){const x=40+Math.random()*176,y=90+Math.random()*80,r=20+Math.random()*60,gr=g.createRadialGradient(x,y,0,x,y,r);gr.addColorStop(0,'rgba(255,255,255,.16)');gr.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=gr;g.fillRect(0,0,256,256)}return c})());
  const add=(x,y,z,w,hh,op)=>{const sp=new T.Sprite(new T.SpriteMaterial({map:mt,color:'#7d8794',transparent:true,opacity:op,depthWrite:false,fog:false}));sp.scale.set(w,hh,1);sp.position.set(x,y,z);sp.userData.dyn=1;S.add(sp);MIST.push({sp,x,z,op,ph:rnd()*9})};
  for(let i=0,k=0;i<0;i++){const x=-38+rnd()*90,z=-46+rnd()*92;if(busy(x,z,1.5)||z>48)continue;k++;add(x,.5+rnd()*1.1,z,7+rnd()*9,2.4+rnd()*2.2,.22+rnd()*.2)}
  for(let i=0;i<0;i++)add(-150+rnd()*300,1.2+rnd()*2,60+rnd()*110,40+rnd()*40,5+rnd()*4,.07+rnd()*.06)}
 // ---------------- base light ----------------
 const pmrem=new T.PMREMGenerator(R);S.environment=pmrem.fromScene(new RoomEnvironment(),.04).texture;S.environmentIntensity=.008;
 const hemi=new T.HemisphereLight('#59606e','#1c1c20',.03);S.add(hemi);
 const moonL=new T.DirectionalLight('#9db4ff',.22);moonL.position.set(-220,140,120);S.add(moonL);
 const head=new T.SpotLight('#ffe9c4',7,10,.55,.6,1.5);head.castShadow=true;head.shadow.mapSize.set(512,512);head.shadow.bias=-.0006;head.shadow.camera.near=.2;cam.add(head);head.position.set(.15,-.1,0);head.target.position.set(0,-.2,-1);cam.add(head.target);
 const POOL=Array.from({length:6},()=>{const l=new T.PointLight('#fff',0,8,1.6);S.add(l);return l});
 const SPOT=Array.from({length:2},()=>{const l=new T.SpotLight('#fff',0,8,1.25,.75,1.6);l.castShadow=true;l.shadow.mapSize.set(512,512);l.shadow.bias=-.0008;l.shadow.normalBias=.02;l.shadow.camera.near=.15;l.shadow.autoUpdate=false;S.add(l);S.add(l.target);return l});

 // ---------------- main lab furniture ----------------
 const bench=(x0,x1,z0,z1,y=0,h=.9)=>{const w=x1-x0,d=z1-z0;aoUnder(x0,x1,z0,z1,y);box(w-.06,h-.08,d-.06,WHITE,(x0+x1)/2,y+(h-.08)/2+.04,(z0+z1)/2);box(w+.04,.05,d+.04,TOP,(x0+x1)/2,y+h-.02,(z0+z1)/2);
  const n=Math.max(1,Math.round(w/.6));for(let i=0;i<n;i++){const cx=x0+(i+.5)*w/n;for(const zz of [z0-.005,z1+.005])box(.2,.02,.02,GREY,cx,y+h-.2,zz)}solid(x0,x1,z0,z1,y,y+h)};
 const shelfUp=(x0,x1,z,h,y=0)=>{solid(x0,x1,z-.17,z+.17,y+.92,y+h+.6,.05);box(x1-x0,.03,.28,TOP,(x0+x1)/2,y+h,z);const n=Math.max(1,Math.round((x1-x0)/1.2));for(let i=0;i<=n;i++){const x=x0+.03+(x1-x0-.06)*i/n;box(.035,h-.9+.45,.035,STEEL,x,y+.9+(h-.9+.45)/2,z);box(.035,.02,.26,STEEL,x,y+h-.025,z);box(.07,.008,.07,STEEL,x,y+.904,z)}box(x1-x0,.025,.02,STEEL,(x0+x1)/2,y+h+.35,z);box(x1-x0,.025,.02,STEEL,(x0+x1)/2,y+h+.08,z+.13)};
 const GL=c=>M(c,{roughness:.2,transparent:true,opacity:.8,flatShading:false});
 const bottles=(x0,x1,y,z)=>{const cols=['#d9a441','#6b8fd6','#7ac287','#d06a7a','#c9c4b8','#9a7ad0'];for(let x=x0;x<x1;x+=.16+rnd()*.1){const c=cols[(rnd()*cols.length)|0],h=.07+rnd()*.08;cyl(.03,.034,h,GL(c),x,y+h/2,z,8)}};
 const pcr=(x,y,z,grp,ry=0)=>{const g=new T.Group();g.position.set(x,y,z);g.rotation.y=ry;S.add(g);box(.42,.24,.36,M('#dfe3e6',{roughness:.4}),0,.12,0,g);box(.4,.06,.3,M('#b8c0c8'),0,.27,-.02,g);screen(.16,.07,digTex('95.0','#7dff9a'),.08,.16,.181,0,grp,g);return g};
 const rack=(x,y,z)=>{box(.36,.06,.14,M('#e0e0e0'),x,y+.03,z);const cs=['#ffd36a','#6aa8ff','#ff7a7a','#7dd69a'];for(let i=0;i<6;i++)cyl(.018,.014,.12,GL(cs[i%4]),x-.15+i*.06,y+.1,z,6)};
 const HAND2=M('#cfd4da',{roughness:.2,metalness:.85}),BLK=M('#24272d',{roughness:.45}),CHR=M('#dfe3e8',{roughness:.2,metalness:.85}),PLA=M('#e9ebee',{roughness:.4});
 const lathe=(pts,mat,x,y,z,seg=16,par=S)=>{const m=sh(new T.Mesh(new T.LatheGeometry(pts.map(p=>new T.Vector2(p[0],p[1])),seg),mat));m.position.set(x,y,z);par.add(m);return m};
 const scope2=(x,z,ry=0,y=.9)=>{const g=new T.Group();g.position.set(x,y,z);g.rotation.y=ry;S.add(g);lathe([[0,0],[.13,0],[.14,.02],[.12,.04],[0,.04]],PLA,0,0,0,20,g);box(.05,.32,.07,PLA,0,.2,.08,g);
  const arm=box(.06,.06,.2,PLA,0,.36,.0,g);box(.16,.02,.14,BLK,0,.16,-.02,g);const tb=cyl(.022,.026,.18,BLK,0,.43,-.06,12,g);tb.rotation.x=-.5;for(const sx of [-.025,.025]){const e=cyl(.012,.014,.08,BLK,sx,.52,-.1,10,g);e.rotation.x=-.6}
  cyl(.035,.035,.04,CHR,0,.3,-.07,12,g);for(let i=0;i<3;i++){const o=cyl(.01,.008,.05,CHR,Math.cos(i*2.1)*.025,.26,-.07+Math.sin(i*2.1)*.025,8,g)}cyl(.03,.03,.02,BLK,.05,.22,.08,12,g).rotation.z=Math.PI/2;cyl(.03,.03,.02,BLK,-.05,.22,.08,12,g).rotation.z=Math.PI/2};
 const officeChair=(x,z,ry=0,y=0)=>{solid(x-.28,x+.28,z-.28,z+.28,y,y+1.05);const g=new T.Group();g.position.set(x,y,z);g.rotation.y=ry;S.add(g);for(let i=0;i<5;i++){const a=i*Math.PI*2/5,l=box(.26,.03,.04,BLK,Math.cos(a)*.13,.07,Math.sin(a)*.13,g);l.rotation.y=-a;cyl(.025,.025,.03,BLK,Math.cos(a)*.26,.03,Math.sin(a)*.26,8,g)}
  cyl(.025,.025,.36,CHR,0,.26,0,10,g);box(.46,.07,.44,TM(TX.fab,'#9aa4b4',{roughness:.95}),0,.48,0,g);box(.44,.5,.06,TM(TX.fab,'#9aa4b4',{roughness:.95}),0,.8,.22,g);box(.04,.3,.04,BLK,0,.55,.2,g);aoUnder(x-.3,x+.3,z-.3,z+.3,y,.05)};
 const stool=(x,z,y=0)=>{solid(x-.19,x+.19,z-.19,z+.19,y,y+.66);lathe([[0,0],[.17,0],[.17,.03],[.03,.05],[.025,.55],[.16,.6],[.17,.65],[0,.66]],TM(TX.plas2,'#a9b0b8',{roughness:.6}),x,y,z,14);cyl(.15,.15,.015,CHR,x,y+.22,z,16).rotation.x=Math.PI/2*0;aoUnder(x-.18,x+.18,z-.18,z+.18,y,.04)};
 const faucet=(x,y,z,ry=0)=>{const g=new T.Group();g.position.set(x,y,z);g.rotation.y=ry;S.add(g);cyl(.02,.025,.25,CHR,0,.12,0,10,g);const sp=new T.Mesh(new T.TorusGeometry(.08,.014,8,16,Math.PI),CHR);sp.position.set(0,.25,-.08);sp.rotation.y=Math.PI/2;g.add(sp);cyl(.012,.012,.05,CHR,0,.2,-.16,8,g);for(const sx of [-.06,.06])cyl(.012,.012,.06,CHR,sx,.08,0,8,g).rotation.z=Math.PI/2};
 const vent=(x,y,z,w=.6,d=.6)=>{box(w,.02,d,M('#cfd2d6',{roughness:.4,metalness:.3}),x,y-.01,z);for(let i=1;i<6;i++)box(w-.06,.012,.012,M('#9aa0a8'),x,y-.025,z-d/2+i*d/6)};
 const conduit=(x0,z0,x1,z1,y)=>{const L=Math.hypot(x1-x0,z1-z0),c=cyl(.018,.018,L,M('#c9ccd1',{roughness:.4,metalness:.4}),(x0+x1)/2,y,(z0+z1)/2,8);c.rotation.z=Math.PI/2;c.rotation.y=-Math.atan2(z1-z0,x1-x0)};
 const outlet=(x,y,z,ry)=>{const g=new T.Group();g.position.set(x,y,z);g.rotation.y=ry;S.add(g);box(.12,.08,.02,PLA,0,0,0,g);for(const sx of [-.025,.025])cyl(.006,.006,.01,BLK,sx,0,.01,6,g).rotation.x=Math.PI/2};
 const extinguisher=(x,y,z)=>{solid(x-.1,x+.1,z-.1,z+.1,y,y+.55);lathe([[0,0],[.08,0],[.085,.02],[.085,.42],[.06,.48],[.025,.5],[0,.5]],M('#b8261d',{roughness:.35}),x,y,z,16);box(.06,.05,.03,BLK,x,y+.53,z);aoUnder(x-.1,x+.1,z-.1,z+.1,y,.03)};
 const pipettes=(x,y,z)=>{box(.04,.3,.12,PLA,x,y+.15,z);for(let i=0;i<3;i++){const p=lathe([[0,0],[.006,.02],[.016,.06],[.016,.2],[.02,.24],[0,.25]],M(['#e8eaee','#dfe8f2','#f2e8dc'][i]),x+.035,y+.04,z-.04+i*.04,8)}};
 const flask=(x,y,z,c='#7ac287',s=1)=>{lathe([[0,0],[.06*s,0],[.065*s,.01*s],[.02*s,.1*s],[.018*s,.15*s],[.021*s,.155*s],[0,.155*s]],M('#cfe6f2',{transparent:true,opacity:.35,roughness:.05}),x,y,z,16);lathe([[0,0],[.058*s,0],[.06*s,.01*s],[.035*s,.05*s],[0,.05*s]],M(c,{transparent:true,opacity:.7,roughness:.1}),x,y+.002,z,16)};
 const hood=(x0,x1,z,y=0)=>{const w=x1-x0,cx=(x0+x1)/2;box(w,1.2,.08,PLA,cx,y+1.55,z+.35);box(.08,1.3,.75,PLA,x0+.04,y+1.55,z);box(.08,1.3,.75,PLA,x1-.04,y+1.55,z);box(w,.3,.8,PLA,cx,y+2.25,z);box(w-.2,.55,.02,M('#bfe0f0',{transparent:true,opacity:.25,roughness:.05}),cx,y+1.45,z-.36);box(w-.2,.04,.05,CHR,cx,y+1.17,z-.37);const l=lamp(cx,y+2.0,z,'#f2f7ff',2.2,3,'clone');box(w-.3,.02,.1,new T.MeshStandardMaterial({color:'#222',emissive:'#eef6ff',emissiveIntensity:0}),cx,y+2.09,z-.1).userData.dyn=1};
 const scope=(x,z)=>scope2(x,z);
 const scopeOld=(x,z)=>{const g=new T.Group();g.position.set(x,.9,z);S.add(g);box(.24,.04,.3,DARK,0,.02,0,g);box(.06,.36,.06,DARK,0,.2,.1,g);const tb=cyl(.035,.04,.26,GREY,0,.36,-.02,8,g);tb.rotation.x=.5};
 bench(-2.6,2.6,-1,1);shelfUp(-2.4,2.4,0,1.6);bottles(-2.2,2.2,1.615,0);pcr(-2.1,.9,.25,'main');pcr(-1.5,.9,.25,'main',.2);rack(-.8,.9,.4);
 box(.5,.12,.3,new T.MeshStandardMaterial({color:'#4a7bd8',transparent:true,opacity:.55,emissive:'#3a6bd8',emissiveIntensity:.25,roughness:.1}),.8,.97,.3);monitor(1.9,.9,-.35,0,plotTex('#0b1a2e',['#6af','#fd6']),'main');
 // the building terminal (old PC on the west desk) is always on
 aoUnder(-8.5,-6.9,2.2,3,0,.3);box(1.6,.05,.8,TM(TX.wood,'#c9ad86'),-7.7,.76,2.6);for(const [x,z] of [[-8.45,2.25],[-8.45,2.95],[-6.95,2.25],[-6.95,2.95]])box(.05,.74,.05,STEEL,x,.37,z);solid(-8.5,-6.9,2.2,3.0);
 const termTex=texOf(160,100,(g,w,h)=>{g.fillStyle='#0a1a10';g.fillRect(0,0,w,h);g.fillStyle='#6f8';g.font='10px monospace';['BUILDING SYSTEM v2.3','> night mode','> 3 tasks pending','> press any key_'].forEach((l,i)=>g.fillText(l,8,18+i*16))});
 const tg=monitor(-7.9,.78,2.7,Math.PI/2,termTex,'always');lamp(-7.5,1.3,2.7,'#5fff9a',1.2,2.6,'always');
 officeChair(-6.6,2.6,-Math.PI/2);
 bench(6.9,8.6,1.6,3.4);cyl(.32,.32,.8,new T.MeshStandardMaterial({color:'#bfe3ff',transparent:true,opacity:.25,roughness:.05}),7.9,1.32,2.5,16);const liquid=cyl(.29,.29,.5,new T.MeshStandardMaterial({color:'#6bc47a',emissive:'#3a8a4a',emissiveIntensity:.15,transparent:true,opacity:.7}),7.9,1.17,2.5,16);
 box(.35,.4,.3,M('#dfe3e6'),7.4,1.1,3.05);screen(.2,.08,digTex('37.0','#7dff9a'),7.4,1.18,3.205,0,'main');
 bench(-8.6,-3.5,-3.6,-2.8);bench(3.5,7.6,-3.6,-2.8);shelfUp(-8.4,-3.7,-3.4,1.6);shelfUp(3.7,7.4,-3.4,1.6);bottles(-8.2,-4,1.615,-3.4);bottles(4,7.2,1.615,-3.4);
 scope(-7.6,-3.2);scope(-5.2,-3.2);monitor(-4.2,.9,-3.35,0,plotTex('#130f22',['#c8f','#8ff']),'main');box(.8,.5,.55,M('#e8eaec',{roughness:.4}),5.2,1.15,-3.2);monitor(6.8,.9,-3.35,0,plotTex('#0b1a12',['#ff6a6a','#6aa8ff','#ffd36a']),'main');
 bench(-8.6,-3.5,-6.2,-5.4);bench(3.5,7.6,-6.2,-5.4);for(const x of [-8,-7.3]){box(.6,.55,.5,M('#e4e6e8'),x,1.18,-5.8);screen(.18,.07,digTex('37.0','#ffb56a'),x,1.32,-5.545,0,'main')}
 box(.3,.03,.22,M('#7a4a2a'),-4.9,.93,-5.6);pcr(4.3,.9,-5.8,'main');box(.7,.3,.45,STEEL,6.8,1.05,-5.8);
 aoUnder(8.27,9,-1.78,.58);for(const z of [-1.4,-.6,.2]){box(.7,1.95,.75,M('#f0f1f2',{roughness:.4}),8.62,.98,z);screen(.14,.06,digTex('-20','#ff6a6a'),8.26,1.7,z,-Math.PI/2,'always')}solid(8.2,9,-1.8,.6);
 aoUnder(-8.2,-6.6,6.35,6.75);box(1.6,1.9,.4,TM(TX.wood,'#d8c4a8'),-7.4,.95,6.55);for(const y of [.5,1.02,1.5])box(1.5,.03,.36,TM(TX.wood,'#c0ab8c'),-7.4,y,6.5);for(let i=0;i<14;i++)box(.06,.3,.24,M(['#7a4a2a','#2a4a7a','#7a2a3a','#2a6a4a'][i%4]),-8.05+i*.07+(i>7?.25:0),1.2,6.52);solid(-8.3,-6.5,6.3,7);
 bench(5.8,7.6,6.2,6.9);box(.5,.05,.35,STEEL,6.6,.94,6.5);box(.46,.14,.31,M('#9aa0a8',{roughness:.25,metalness:.7}),6.6,.86,6.5);faucet(6.6,.92,6.78,0);
 box(2.4,1.2,.03,M('#ffffff',{roughness:.3}),-3,1.6,6.98);box(1.4,1,.03,TM(TX.wood,'#d9a06a'),3.2,1.5,6.98);box(1.2,2.2,.06,M('#b9c2c9',{metalness:.3}),-6.5,1.1,6.97);
 // signs over the doors
 const sign=(txt,x,y,z,ry,bg='#1f6',fg='#022')=>{const m=new T.Mesh(new T.PlaneGeometry(.9,.22),new T.MeshStandardMaterial({color:'#000',emissive:'#fff',emissiveMap:signTex(txt,bg,fg),emissiveIntensity:.9}));m.position.set(x,y,z);m.rotation.y=ry;S.add(m);return m};
 const exitSign=sign('EXIT',0,2.65,-6.87,0);lamp(0,2.4,-6.5,'#3f9',1.2,4,'always');
 sign('CLONING',8.86,2.65,4.9,-Math.PI/2,'#e8e2d0','#333');sign('STAIRS ↓',8.86,2.65,-4.6,-Math.PI/2,'#e8e2d0','#333');sign('COLD ROOM',16.06,-1.3,-4,-Math.PI/2,'#2a4b8a','#e8f2ff');
 // main lab lights: 8 warm pendants + a buzzing neon by the east doors
 [[-1.6,0],[1.6,0],[-7.6,2.5],[7.6,2.5],[-6,-3.2],[6,-3.2],[-6,-5.8],[6,-5.8],[-3.2,3.7],[3.2,3.7]].forEach(([x,z],i)=>pendant(x,3.9,z,'main','#ffd7a3',i===5?1:i===8?2:i===2?3:0,2.3));
 neon(8.2,2.95,-4.6,1.2,'z','#dfefff','always',2,2.5);
 // details: stools, vents, conduits, outlets, extinguishers, pipettes, flasks
 for(const [x,z] of [[-5.6,-2.3],[-7,-2.3],[5,-2.3],[-1.8,1.5],[1.2,1.5],[-5.6,-4.9],[5.6,-4.9]])stool(x,z);
 for(const [x,z] of [[-5,4],[5,4],[-5,-1],[5,-1],[0,-5]])vent(x,5-.005,z);conduit(-8.9,-6.9,8.9,-6.9,4.7);conduit(8.9,-6.9,8.9,6.9,4.7);
 
 extinguisher(8.75,0,3.9);extinguisher(-8.75,0,5.6);extinguisher(9.5,0,-6.75);
 pipettes(-.3,.9,.6);pipettes(-6.6,.9,-3.3);flask(-.2,.9,-.4,'#d9a441');flask(.1,.9,-.6,'#6b8fd6',.8);flask(-6.9,.9,-5.7,'#d06a7a');flask(4.9,.9,-5.6,'#7ac287',1.2);
 // ---- a fuller, abandoned main lab ----
 const CARD=TM(TX.card,'#e8d9c0',{roughness:.9}),CARD2=M('#9c7a4e',{roughness:.9});
 const crate=(x,z,w,h,d,y=0,ry=0,mat=CARD)=>{const m=box(w,h,d,mat,x,y+h/2,z);m.rotation.y=ry;box(w*.98,.012,d*.3,M('#d8c9a8'),x,y+h+.006,z).rotation.y=ry;return m};
 const stack=(x,z,n,ry=0,y0=0)=>{let y=y0;for(let i=0;i<n;i++){const w=.45+rnd()*.25,h=.3+rnd()*.2,d=.35+rnd()*.2;crate(x+(rnd()-.5)*.08,z+(rnd()-.5)*.08,w,h,d,y,ry+(rnd()-.5)*.3,i%2?CARD2:CARD);y+=h}aoUnder(x-.4,x+.4,z-.35,z+.35,y0);solid(x-.35,x+.35,z-.3,z+.3,y0,y)};
 const gas=(x,z)=>{for(const dx of [-.14,.14])lathe([[0,0],[.11,0],[.115,.04],[.115,1.25],[.08,1.38],[.03,1.42],[0,1.42]],M(dx<0?'#2f5d8a':'#5a5f66',{roughness:.4,metalness:.3}),x+dx,0,z,16);box(.5,.03,.03,CHR,x,1.05,z+.12);aoUnder(x-.3,x+.3,z-.15,z+.15);solid(x-.28,x+.28,z-.15,z+.15)};
 const cart=(x,z,ry=0)=>{const g=new T.Group();g.position.set(x,0,z);g.rotation.y=ry;S.add(g);for(const y of [.25,.85])box(.9,.03,.5,STEEL,0,y,0,g);for(const [a,b] of [[-.42,-.22],[.42,-.22],[-.42,.22],[.42,.22]]){box(.025,.85,.025,STEEL,a,.45,b,g);cyl(.04,.04,.03,BLK,a,.04,b,10,g).rotation.x=Math.PI/2}box(.3,.2,.25,PLA,-.2,.97,0,g);box(.25,.12,.2,M('#4a7bd8'),.2,.93,0,g);box(.3,.15,.3,CARD,.1,.34,0,g);aoUnder(x-.5,x+.5,z-.3,z+.3);solid(x-.5,x+.5,z-.3,z+.3)};
 const centrifuge=(x,y,z)=>{lathe([[0,0],[.2,0],[.22,.05],[.22,.22],[.18,.25],[0,.25]],PLA,x,y,z,20);box(.16,.06,.02,BLK,x,y+.12,z+.22);cyl(.17,.17,.02,M('#c7ccd2',{roughness:.3,metalness:.4}),x,y+.255,z,20)};
 const balance=(x,y,z)=>{box(.3,.08,.35,PLA,x,y+.04,z);box(.24,.24,.26,M('#cfe6f2',{transparent:true,opacity:.25,roughness:.05}),x,y+.2,z-.02);box(.1,.04,.02,BLK,x,y+.05,z+.18)};
 const iceBucket=(x,y,z)=>{lathe([[0,0],[.12,0],[.14,.14],[.13,.15],[0,.15]],M('#3d7bd0',{roughness:.6}),x,y,z,16);for(let i=0;i<5;i++)cyl(.012,.01,.05,GL(['#ffd36a','#ff7a7a','#7dd69a'][i%3]),x-.05+i*.025,y+.15,z,6)};
 const binder=(x,y,z,n)=>{for(let i=0;i<n;i++)box(.05,.3,.24,M(['#2a4a7a','#7a2a3a','#2a6a4a','#5a5f66','#a07a2a'][i%5],{roughness:.7}),x+i*.06,y+.15,z)};
 const floorPaper=(x,z,y=0)=>{const p=new T.Mesh(new T.PlaneGeometry(.21,.29),M('#e9e4d6',{roughness:.9,side:T.DoubleSide}));p.rotation.x=-Math.PI/2;p.rotation.z=rnd()*6;p.position.set(x,y+.006,z);S.add(p)};
 const leaf=(x,z,y=0)=>{const l=new T.Mesh(new T.PlaneGeometry(.13,.13),rnd()<.6?LEAFM:LEAF2);l.rotation.x=-Math.PI/2;l.rotation.z=rnd()*6;l.position.set(x,y+.008,z);S.add(l)};
 const root=(pts)=>{const curve=new T.CatmullRomCurve3(pts.map(p=>new T.Vector3(...p)));S.add(new T.Mesh(new T.TubeGeometry(curve,30,.025,6),M('#4a3a28',{roughness:.9})));for(let i=0;i<14;i++){const p=curve.getPoint(rnd());leaf(p.x+(rnd()-.5)*.2,p.z+(rnd()-.5)*.2)}};
 // row A: two half-benches in the empty front half, full of kit
 bench(-5.5,-1.4,3.3,4.1);bench(1.4,5.5,3.3,4.1);shelfUp(-5.3,-1.6,3.55,1.55);shelfUp(1.6,5.3,3.55,1.55);bottles(-5.2,-1.8,1.565,3.55);bottles(1.8,5.2,1.565,3.55);
 centrifuge(-4.8,.9,3.75);balance(-3.6,.9,3.8);iceBucket(-2.7,.9,3.85);pipettes(-2.1,.9,3.65);rack(3.6,.9,3.9);centrifuge(2.2,.9,3.75);flask(4.4,.9,3.85,'#d9a441');monitor(5,.9,3.55,0,plotTex('#111821',['#7df','#fd6']),'main');
 for(const [x,z] of [[-4.2,4.6],[-2.4,4.7],[2.8,4.6]])stool(x,z);
 // clutter, crates, cart, gas, shelving
 stack(-8.4,-1.2,3);stack(-8.3,-.4,2,.3);stack(8.35,6.5,2,.2);stack(-4.9,6.5,2,.1);stack(4.6,6.5,3,-.2);gas(-8.5,4.3);cart(-.2,5.3,.25);
 box(1.9,2.1,.45,STEEL,.4,1.05,6.7);solid(-.6,1.4,6.45,7);for(const y of [.4,.9,1.4,1.9])box(1.85,.025,.42,STEEL,.4,y,6.7);binder(-.4,.92,6.7,8);binder(.3,1.42,6.7,6);crate(1,6.7,.45,.3,.35,.41);crate(-.2,6.7,.5,.32,.38,1.91,.2);
 const tip=box(.46,.07,.44,M('#2d3440',{roughness:.8}),2.4,.24,5.6);tip.rotation.set(1.3,.4,.2);// an overturned chair seat
 for(let i=0;i<14;i++)floorPaper(-6+rnd()*12,-6+rnd()*11.5);for(let i=0;i<60;i++)leaf(-8.8+rnd()*2.2,-4.8+rnd()*9.6);
 root([[-9,.02,-3.8],[-8,.03,-3.4],[-7,.02,-3.6],[-6.2,.03,-3.1],[-5.6,.02,-2.6]]);root([[-9,.02,1.5],[-8.2,.03,1.2],[-7.3,.02,1.6],[-6.8,.03,1.3]]);root([[-9,.6,-1],[-9,.2,-.6],[-8.5,.02,-.4],[-7.6,.03,-.9]]);
 // the ceiling has seen better days: cable trays, hanging cables, missing tiles
 for(const x of [-4.5,4.5])box(.3,.06,13.6,M('#8d9298',{roughness:.5,metalness:.4}),x,3.7,0);for(const x of [-4.5,4.5])for(let z=-6.5;z<=6.5;z+=1.6)cyl(.008,.008,1.3,STEEL,x,4.35,z,4);
 for(const [x,z] of [[-2.5,2.5],[3.4,-1.6],[-6.6,-4.4]]){box(.6,.02,.6,M('#0a0b0f',{roughness:1}),x,4.985,z)}
 {const t=box(.6,.02,.6,TM(TX.ceil,'#ffffff'),-2.3,.02,2.2);t.rotation.set(.08,.5,.05);}
 for(const [x0,z0] of [[-2.5,2.5],[3.4,-1.6]]){const c=new T.CatmullRomCurve3([new T.Vector3(x0,4.98,z0),new T.Vector3(x0+.2,4.1,z0+.1),new T.Vector3(x0+.1,3.3,z0-.1)]);S.add(new T.Mesh(new T.TubeGeometry(c,12,.012,5),BLK))}
 // dust in the air
 const DN=160,dp=new Float32Array(DN*3);for(let i=0;i<DN;i++)dp.set([(rnd()-.5)*17,.3+rnd()*4.2,(rnd()-.5)*13],i*3);const dg=new T.BufferGeometry();dg.setAttribute('position',new T.BufferAttribute(dp,3));const dust=new T.Points(dg,new T.PointsMaterial({color:'#e8e0d0',size:.018,transparent:true,opacity:.45,depthWrite:false}));dust.userData.dyn=1;S.add(dust);
 const lampPost=(x,z)=>{lathe([[0,0],[.09,0],[.07,.1],[.045,.2],[.04,3.2],[0,3.2]],M('#2b2f35',{roughness:.5,metalness:.5}),x,0,z,10);box(.35,.12,.35,M('#2b2f35'),x,3.25,z);box(.26,.05,.26,new T.MeshStandardMaterial({color:'#222',emissive:'#ffcf8a',emissiveIntensity:2}),x,3.18,z);lamp(x,2.9,z,'#ffc98a',3.5,9,'always')};
 lampPost(-2.2,-11);lampPost(6.9,-19);lampPost(12.5,-9.5);lampPost(19,-9.5);lampPost(26.5,0);lampPost(-11.5,9.5);
 // ---------------- cloning room ----------------
 bench(9.6,16.6,-.95,-.15);shelfUp(9.8,16.4,-.7,1.65);bottles(10,16,1.665,-.7);bench(10.4,16.6,6.15,6.95);
 const thermo=pcr(13.2,.9,-.45,'clone');const gelbox=box(.5,.12,.3,new T.MeshStandardMaterial({color:'#4a7bd8',transparent:true,opacity:.55,emissive:'#3a6bd8',emissiveIntensity:.2,roughness:.1}),15.6,.97,-.5);box(.18,.1,.12,DARK,15.95,.96,-.5);
 rack(10.6,.9,-.5);box(.2,.28,.2,M('#dfe3e6'),11.1,1.04,-.5);// vortex
 box(.18,.16,.24,M('#e8eaec'),12.72,1,6.55);screen(.1,.05,digTex('A260','#7df'),12.72,1.02,6.42,Math.PI,'clone');// nanodrop
 box(.5,.4,.4,M('#e4e6e8'),14.6,1.1,6.55);screen(.16,.07,digTex('37.0','#ffb56a'),14.6,1.2,6.34,Math.PI,'clone');// incubator for plates
 for(let i=0;i<5;i++){const p=cyl(.05,.05,.015,M('#f2e8c8',{transparent:true,opacity:.8}),15.5+i*.12,.91+(i%2)*.016,6.4,14)}
 bench(16.2,16.9,.4,2.2);box(.5,.05,.4,STEEL,16.5,.94,1.3);faucet(16.78,.92,1.3,Math.PI/2);monitor(13.3,0.9,6.7,Math.PI,plotTex('#120c08',['#ffd36a']),'clone');
 [[11,2],[14.5,2],[11,5],[14.5,5]].forEach(([x,z],i)=>neon(x,3.05,z,1.4,'x','#eaf4ff','clone',i===2?1:0,4.5));
 neon(12.8,3.05,3.5,1.4,'x','#dfefff','always',3,1.2);// one broken tube flickers even with the power off
 hood(10.5,12.3,6.55);box(.32,.7,.32,STEEL,11.4,2.75,6.6);officeChair(12.2,5.6,Math.PI);stool(14.6,5.7);stool(11.2,.5);stool(13.4,.5);pipettes(14,.9,-.5);flask(12.6,.9,-.55,'#ffd36a');flask(15,.9,6.55,'#c8a2ff',.9);
 vent(13,3.1-.005,2.5);vent(13,3.1-.005,5.5);conduit(9.3,6.9,16.9,6.9,2.8);extinguisher(9.5,0,.0);
 for(const x of [11,13,15])outlet(x,1.15,-.865,0);
 // ---------------- stairwell & cold room ----------------
 // caged bulkhead lamps fixed on a north wall (wall face at z=-6.88): the light comes out of a visible fitting
 const bulk=(x,y,col,int,dist)=>{const wz=-6.88;box(.28,.2,.04,M('#3a3e44',{roughness:.6,metalness:.3}),x,y,wz+.02);const ln=box(.2,.12,.07,new T.MeshStandardMaterial({color:'#2a2018',emissive:col,emissiveIntensity:1.4,roughness:.3}),x,y,wz+.07);ln.userData.dyn=1;
  for(const dx of [-.07,0,.07])box(.012,.15,.012,M('#2b2f35',{metalness:.5,roughness:.5}),x+dx,y,wz+.112);box(.22,.012,.012,M('#2b2f35',{metalness:.5,roughness:.5}),x,y,wz+.112);lamp(x,y-.05,wz+.3,col,int,dist,'always')};
 bulk(9.6,2.5,'#ff9a4a',1.2,6);
 bulk(15.8,-1.7,'#ff9a4a',1.1,6);
 bench(16.6,22.6,-8.3,-7.6,-4,.9);
 conduit(16.4,-8.4,22.9,-8.4,-1.6);conduit(16.4,-1.6,22.9,-1.6,-1.5);for(let i=0;i<4;i++)cyl(.06,.06,6.6,M('#a8b4c0',{roughness:.3,metalness:.5}),19.7,-1.55-i*.0,-8.1+i*.15,10).rotation.z=Math.PI/2;
 vent(19.5,-1.31,-5,.8,.5);extinguisher(16.75,-4,-2);
 bench(17,21.6,-2.3,-1.6,-4,.9);
 aoUnder(22.17,22.93,-6.9,-1.6,-4);const freezers=[];let fzClosed=null;for(let i=0;i<4;i++){const z=-6.4+i*1.1,FZ=M('#f2f4f6',{roughness:.35});
  if(i===0){const yb=-4,x0=22.2,x1=22.93;box(.05,1.9,.95,FZ,x1-.025,yb+.95,z);for(const zz of [z-.45,z+.45])box(x1-x0,1.9,.05,FZ,(x0+x1)/2,yb+.95,zz);box(x1-x0,.06,.95,FZ,(x0+x1)/2,yb+1.87,z);box(x1-x0,.12,.95,FZ,(x0+x1)/2,yb+.06,z);
   box(.02,1.75,.85,M('#c9d6e0',{roughness:.6}),x1-.06,yb+.95,z);for(const y of [.55,.95,1.35])box(x1-x0-.08,.02,.85,STEEL,(x0+x1)/2,yb+y,z);
   for(let k=0;k<9;k++)box(.14,.1,.18,M(['#d8e4f2','#f2e4d8','#ffe0f0'][k%3]),x0+.2+(k%2)*.25,yb+.61+Math.floor(k/3)*.4,z-.3+(k%3)*.3);solid(x0,x1,z-.48,z+.48,yb,yb+1.9);
   fzClosed=new T.Group();fzClosed.userData.dyn=1;fzClosed.userData.noHit=1;S.add(fzClosed);box(.05,1.88,.95,FZ,x0-.03,yb+.95,z,fzClosed);box(.04,.5,.04,HAND2,x0-.07,yb+1.1,z+.38,fzClosed);fzClosed.add(screen(.16,.07,digTex('-80','#ff6a6a'),x0-.06,-2.3,z,-Math.PI/2,'cold'))}
  else{const fz=box(.75,1.9,.95,FZ,22.55,-3.05,z);freezers.push(fz);screen(.16,.07,digTex('-80','#ff6a6a'),22.16,-2.3,z,-Math.PI/2,'cold');box(.04,.5,.04,HAND2,22.13,-2.9,z+.38)}}
 for(let i=0;i<14;i++)cyl(.035,.035,.12,M(['#ffffff','#d8ecff','#ffe0f0'][i%3]),17+i*.3,-3.04,-7.95,8);
 for(let k=0;k<3;k++)for(let i=0;i<6;i++)box(.24,.12,.18,M(['#d8e4f2','#f2e4d8','#e4f2d8'][(i+k)%3]),17.2+i*.5,-2.6+k*.45,-8.2);for(let k=0;k<3;k++)box(3.1,.03,.32,STEEL,18.45,-2.68+k*.45,-8.2);
 [[18,-5],[21,-5]].forEach(([x,z],i)=>neon(x,-1.35,z,1.6,'x','#a8d8ff','cold',i?1:0,4));
 lamp(22,-2.6,-5,'#ff5a5a',.6,3,'cold');
 // frost on the cold-room floor
 for(let i=0;i<40;i++){const f=new T.Mesh(new T.CircleGeometry(.15+rnd()*.35,7),M('#dff2ff',{transparent:true,opacity:.18,roughness:.2}));f.rotation.x=-Math.PI/2;f.position.set(16.6+rnd()*6,-3.99,-8.2+rnd()*6.4);S.add(f)}

 // ================= FLOOR 1 (y=3.6): glass bridge, corridor, sequencing, office, microscopy, control room =================
 {const Y=3.6;
  // stairwell up-flight, top landing, rails, slabs under the raised rooms
  for(let i=0;i<20;i++){const x=10.6+i*.2,y=(i+1)*.18;box(.2,.06,1.6,MET,x+.1,y-.03,-6);box(.04,.18,1.6,M('#5b6068',{metalness:.5}),x,y-.09,-6)}
  {const r=box(Math.hypot(4,3.6),.05,.05,STEEL,12.6,1.8+.95,-5.18);r.rotation.z=Math.atan2(3.6,4);for(let i=0;i<=4;i++)box(.04,.95,.04,STEEL,10.6+i,i*.9+.47,-5.18)}
  box(1.5,.12,3.78,MET,15.34,Y-.06,-5);box(.05,.05,.42,STEEL,14.62,Y+.95,-5.0);for(const z of [-5.18,-4.82])box(.04,.95,.04,STEEL,14.62,Y+.47,z);
  box(7.7,.24,14.2,CONC,20.75,Y-.13,.5);for(const [x,z] of [[17.1,-6.4],[24.4,-6.4],[17.1,7.4],[24.4,7.4],[20.7,-1],[20.7,7.4]])box(.35,Y-.25,.35,CONC,x,(Y-.25)/2,z);box(1.4,.24,2,CONC,15.3,Y-.13,-2);
  // floors and some abandoned clutter shared by all rooms
  flat(14.6,16,-3,-1,Y+.002,tileMat(1.4,2));flat(9.2,24.5,-1,1,Y+.002,tileMat(15.3,2));flat(9.2,14,1,7.5,Y+.002,tileMat(4.8,6.5));flat(14,18.8,1,7.5,Y+.002,tileMat(4.8,6.5));flat(18.8,24.5,1,7.5,Y+.002,tileMat(5.7,6.5));flat(18.5,24.5,-6.5,-1,Y+.002,tileMat(6,5.5));
  for(const [x0,z0,x1,z1] of [[11,1,12.4,1.12],[15.6,1,16.8,1.12],[21,1,22.2,1.12],[19.5,-1.12,20.7,-1],[14.8,-1.12,15.8,-1],[14.8,-3.12,15.8,-2.88]])flat(x0,x1,z0,z1,Y+.003,tileMat(x1-x0,z1-z0));
  // ---- corridor: lockers, notice boards, broken window, emergency neons ----
  for(let i=0;i<6;i++){const x=17.6+i*.52;box(.5,1.9,.45,TM(TX.metal,'#c9d2d9',{roughness:.55,metalness:.05}),x,Y+.95,.66);box(.005,1.86,.006,M('#1e2228',{roughness:.8}),x+.255,Y+.95,.43);for(let v=0;v<5;v++)box(.3,.012,.006,M('#2a2f36',{roughness:.8}),x,Y+1.62+v*.035,.432);box(.025,.12,.03,M('#cfd4da',{roughness:.2,metalness:.85}),x+.18,Y+1.05,.425);box(.08,.04,.004,M('#e8e2cc',{roughness:.6}),x,Y+1.38,.432)}solid(17.35,20.5,.44,.88,Y,Y+1.9);
  box(1.3,.9,.03,TM(TX.wood,'#d9a06a'),13.6,Y+1.5,.9);box(1.3,.9,.03,TM(TX.wood,'#d9a06a'),10.6,Y+1.5,-.9);
  stack(23.6,.4,2,0,Y);stool(22.8,-.4,Y);for(let i=0;i<10;i++)floorPaper(9.6+rnd()*14,-.7+rnd()*1.4,Y);for(let i=0;i<40;i++)leaf(16.5+rnd()*2,-.85+rnd()*1.2,Y);
  for(let x=10.5;x<24;x+=3)neon(x,Y+2.75,0,1.2,'x','#dfefff',x>15&&x<19?'never':'always',x>15&&x<19?0:(x>20?3:2),1.4);
  // ---- glass bridge ----
  bench(15.64,15.87,-2.45,-1.65,Y,.8);for(let i=0;i<30;i++)leaf(14.7+rnd()*1.2,-2.9+rnd()*1.8,Y);
  // ---- sequencing room ----
  bench(9.35,10.25,1.9,6.4,Y);bench(10.9,12.7,3.6,5.6,Y);bench(9.9,13.5,6.55,7.35,Y);shelfUp(9.5,13.3,7.15,1.65,Y);bottles(9.8,13,Y+1.665,7.15);
  const ngs=(x,z,grp)=>{box(.8,1.5,.85,M('#e8eaee',{roughness:.35}),x,Y+.75,z);box(.6,.35,.02,M('#2a2e36'),x-.41,Y+1.15,z).rotation.y=Math.PI/2;screen(.5,.3,plotTex('#06121e',['#5fd38a','#6aa8ff','#ffd36a','#ff7a7a']),x-.43,Y+1.15,z,-Math.PI/2,grp);box(.5,.04,.6,M('#4a7bd8'),x,Y+1.51,z);solid(x-.42,x+.42,z-.45,z+.45,Y,Y+1.5);aoUnder(x-.45,x+.45,z-.45,z+.45,Y)};
  ngs(13.35,2.2,'seq');ngs(13.35,3.4,'seq');
  pcr(11.4,Y+.9,4.9,'seq');centrifuge(12.3,Y+.9,4.05);pipettes(11.85,Y+.9,7.0);box(.3,.16,.22,M('#4a7bd8',{roughness:.5}),12.5,Y+.98,7.05);monitor(9.8,Y+.9,4.1,Math.PI/2,plotTex('#081420',['#7df']),'seq');
  [[10.6,3],[12.4,3],[11.5,6]].forEach(([x,z],i)=>neon(x,Y+3.15,z,1.3,'x','#eaf4ff','seq',i===2?1:0,4));
  officeChair(11.5,3.0,0,Y);stool(10.6,5.0,Y);
  // ---- bioinformatics office: low, abandoned ----
  const desk=(x,z)=>{box(1.3,.04,.7,TM(TX.wood,'#b89a74'),x,Y+.76,z);for(const [dx,dz] of [[-.6,-.3],[.6,-.3],[-.6,.3],[.6,.3]])box(.04,.74,.04,STEEL,x+dx,Y+.37,z+dz);solid(x-.65,x+.65,z-.35,z+.35,Y,Y+.78);aoUnder(x-.65,x+.65,z-.35,z+.35,Y,.15)};
  for(const [x,z] of [[15.2,2.9],[17.6,2.9],[15.2,5.6],[17.6,5.6]]){desk(x,z);monitor(x,Y+.78,z-.2,0,texOf(128,80,(g,w,h)=>{g.fillStyle='#0a0f18';g.fillRect(0,0,w,h);g.fillStyle='#6f8';g.font='8px monospace';for(let i=0;i<7;i++)g.fillText('>'+'ACGT'.split('').map(()=> 'ACGT'[Math.random()*4|0]).join('').repeat(3),4,10+i*10)}),'office');officeChair(x,z+.75,0,Y)}
  {const r=box(.6,2.1,.8,DARK,18.3,Y+1.05,6.7);solid(18,18.6,6.3,7.1,Y,Y+2.1);for(let i=0;i<8;i++)box(.5,.04,.02,M('#555b66'),18.3,Y+.3+i*.22,6.29)}
  for(const [x,z] of [[15.4,4.2],[17.4,1.8]])box(.6,.02,.6,M('#0a0b0f',{roughness:1}),x,Y+2.385,z);{const t=box(.6,.02,.6,TM(TX.ceil,'#ffffff'),16.4,Y+.02,4.3);t.rotation.set(.1,.7,.06)}
  for(let i=0;i<12;i++)floorPaper(14.4+rnd()*4,1.4+rnd()*5.8,Y);for(let i=0;i<20;i++)leaf(15.2+rnd()*.6,3.9+rnd()*.6,Y);
  neon(15.3,Y+2.35,4.2,1.2,'x','#eaf4ff','office',1,3.2);neon(17.6,Y+2.35,4.2,1.2,'x','#eaf4ff','office',0,3.2);lamp(18.3,Y+1.8,6.2,'#5f9',.6,2,'always');
  // ---- microscopy: dark room, red safelights ----
  bench(19,19.7,1.9,6.6,Y);bench(23.75,24.35,1.6,5.1,Y);bench(21.4,23.5,6.7,7.35,Y);scope2(19.35,3.3,Math.PI/2,Y+.9);scope2(19.35,4.7,Math.PI/2,Y+.9);scope2(24.05,3.0,-Math.PI/2,Y+.9);
  box(.75,1.75,1,M('#d9dcdf',{roughness:.4}),24.0,Y+.875,6.0);solid(23.62,24.38,5.5,6.5,Y,Y+1.75);aoUnder(23.6,24.4,5.5,6.5,Y);
  {box(1.1,1.2,1.1,M('#2b3038',{roughness:.5}),21.6,Y+.6,4.6);box(.5,.5,.5,M('#1b1f26'),21.6,Y+1.45,4.6);cyl(.05,.05,.3,M('#9aa0a8',{metalness:.6}),21.6,Y+1.3,4.05,10).rotation.x=Math.PI/2;solid(21.05,22.15,4.05,5.15,Y,Y+1.7);screen(.6,.36,plotTex('#020a04',['#5f5']),21.6,Y+1.0,4.04,Math.PI,'micro');}
  for(const [x,z] of [[19.1,2],[24.2,6.9]])box(.02,2.6,1.8,M('#14161b',{roughness:1}),x,Y+1.4,z+.6);
  [[20.4,2.2],[23,2.2],[21.8,6.3]].forEach(([x,z])=>{box(.2,.1,.08,new T.MeshStandardMaterial({color:'#000',emissive:'#ff2a1a',emissiveIntensity:2}),x,Y+3.3,z);lamp(x,Y+3.0,z,'#ff3a24',1.8,4.5,'micro')});
  // ---- control room ----
  bench(19.2,23.9,-6.1,-5.2,Y,.8);for(let i=0;i<5;i++)monitor(19.6+i*1.05,Y+.8,-5.95,0,plotTex('#081019',[['#6af','#fd6'],['#f66'],['#5f9','#6af'],['#fd6'],['#c8f']][i]),'ctrl');
  bench(20.9,22.9,-3.6,-2.9,Y);{const p=new T.Group();p.position.set(18.66,Y+1.4,-4);S.add(p);box(.06,1.1,1.6,M('#3a3f48'),0,0,0,p);for(let r=0;r<3;r++)for(let c=0;c<4;c++){box(.05,.08,.05,M('#c9ccd1'),.05,.35-r*.35,-.55+c*.36,p);box(.03,.05,.05,new T.MeshStandardMaterial({color:'#000',emissive:['#f44','#4f9','#fd6'][r],emissiveIntensity:1.2}),.05,.45-r*.35,-.55+c*.36,p)}}
  for(let i=0;i<2;i++){box(.6,2.1,.8,DARK,24.0,Y+1.05,-2.1-i*.9);solid(23.7,24.38,-2.5-i*.9,-1.7-i*.9,Y,Y+2.1)}officeChair(21.2,-4.6,Math.PI,Y);officeChair(22.6,-4.6,Math.PI,Y);box(.6,1.6,.9,DARK,24.05,Y+.8,-4.7);screen(.4,.3,plotTex('#120a1a',['#c8f']),23.74,Y+1.2,-4.7,-Math.PI/2,'ctrl');solid(23.75,24.38,-5.15,-4.25,Y,Y+1.6);
  [[20.2,-3],[22.8,-3],[21.5,-5]].forEach(([x,z],i)=>neon(x,Y+3.35,z,1.3,'x','#eaf4ff','ctrl',i===1?2:0,4));lamp(21.5,Y+1.2,-5.6,'#6af',.8,3,'always');
 }

 // ================= FLOOR 2 (y=7.2) and BASEMENT (y=-4) =================
 {const Y=7.2,B=-4,GL2=new T.MeshStandardMaterial({color:'#bfe0f0',transparent:true,opacity:.22,roughness:.05,depthWrite:false});
  const live=(x,y,z,ry,grp,cols,w=.5,h=.3)=>screen(w,h,plotTex('#06121e',cols),x,y,z,ry,grp);
  const stand=(x0,x1,z0,z1,y,h,mat)=>{box(x1-x0,h,z1-z0,mat,(x0+x1)/2,y+h/2,(z0+z1)/2);solid(x0,x1,z0,z1,y,y+h);aoUnder(x0,x1,z0,z1,y,.1)};
  // ---- stairwell: second upper flight, top landing, rails, light ----
  for(let i=0;i<20;i++){const x=14.6-(i+1)*.2,y=3.6+(i+1)*.18;box(.2,.06,1.6,MET,x+.1,y-.03,-4);box(.04,.18,1.6,M('#5b6068',{metalness:.3}),x+.2,y-.09,-4)}
  {const r=box(Math.hypot(4,3.6),.05,.05,STEEL,12.6,5.4+.95,-4.82);r.rotation.z=-Math.atan2(3.6,4);for(let i=0;i<=4;i++)box(.04,.95,.04,STEEL,14.6-i,3.6+i*.9+.47,-4.82)}
  box(1.4,.12,2.5,MET,9.9,Y-.06,-4.36);box(1.42,.05,.05,STEEL,9.91,Y+.95,-5.6);for(const x of [9.3,9.95,10.6])box(.04,.95,.04,STEEL,x,Y+.47,-5.6);box(1.42,.04,.04,STEEL,9.91,Y+.5,-5.6);box(.04,.04,.8,STEEL,10.62,Y+.5,-5.2);box(.05,.05,.8,STEEL,10.62,Y+.95,-5.2);for(const z of [-5.58,-4.82])box(.04,.95,.04,STEEL,10.62,Y+.47,z);
  bulk(9.9,Y+2.6,'#ff9a4a',1.1,6);
  // ---- the floor-2 block sits on the main lab: a concrete storey band hides the gap ----
  box(18.2,1.94,14,CONC,.1,6.22,0);
  flat(3.4,9.2,-5.6,-2.4,Y+.002,tileMat(5.8,3.2));flat(-9,3.4,-7,1.6,Y+.002,tileMat(12.4,8.6));flat(3.4,9.2,-2.4,7,Y+.002,tileMat(5.8,9.4));flat(-9,3.4,1.6,7,Y+.002,tileMat(12.4,5.4));
  for(const [x0,z0,x1,z1] of [[8.8,-5.2,9.4,-4],[3.1,-4.6,3.7,-3.4],[5.6,-2.7,6.8,-2.1],[-2.6,1.3,-1.2,1.9]])flat(x0,x1,z0,z1,Y+.003,tileMat(x1-x0,z1-z0));
  // ---- lobby ----
  bench(4,7.8,-5.5,-4.95,Y);box(1.2,.8,.03,TM(TX.wood,'#d9a06a'),7.4,Y+1.5,-2.53);stool(7.2,-3.6,Y);for(let i=0;i<8;i++)floorPaper(4+rnd()*4.8,-5+rnd()*2.4,Y);
  neon(6.3,Y+2.75,-4.0,1.2,'x','#dfefff','always',2,1.6);
  // ---- production hall: three fermenters, a maintenance platform, the expression line ----
  for(const x of [-7.6,-5.6,-3.6]){const z=-5.85;lathe([[0,0],[.7,0],[.7,2.3],[.55,2.55],[.2,2.7],[0,2.7]],STEEL,x,Y+.4,z,24);for(const [dx,dz] of [[-.5,-.5],[.5,-.5],[-.5,.5],[.5,.5]])box(.06,.42,.06,STEEL,x+dx,Y+.21,z+dz);
   cyl(.12,.12,.5,STEEL,x,Y+3.3,z,10);cyl(.05,.05,4.6-3.5,M('#c9ccd1',{metalness:.4,roughness:.4}),x,Y+3.55+(4.6-3.55)/2,z,8);box(.3,.4,.08,PLA,x,Y+1.5,z+.72);live(x,Y+1.55,z+.765,0,'prod',['#5f9','#fd6'],.22,.14);
   for(const y of [.9,1.7])cyl(.035,.035,1.4,M('#c9ccd1',{metalness:.4}),x+.9,Y+y,z,8).rotation.z=H;solid(x-.72,x+.72,z-.72,z+.72,Y,Y+3.1)}
  stand(-8.6,-2.3,-5.05,-4.45,Y,1.9,TM(TX.steel,'#aeb4ba',{roughness:.5,metalness:.3}));for(let x=-8.4;x<-2.4;x+=.3)box(.02,.01,.58,M('#5b6068'),x,Y+1.905,-4.75);
  stand(-2.3,-1.6,-5.05,-4.45,Y,1.2,TM(TX.metal,'#a9b6c2',{roughness:.55}));box(.5,.3,.02,PLA,-1.95,Y+.85,-4.44);crate(-1.3,-4.75,.55,.5,.5,Y);solid(-1.58,-1.02,-5.0,-4.5,Y,Y+.5);
  bench(-7.4,1.4,-2.7,-1.9,Y);box(8.6,.04,.34,M('#2b2f35',{roughness:.9}),-3,Y+.94,-2.55);for(let x=-7.2;x<1.3;x+=.4)cyl(.03,.03,.34,STEEL,x,Y+.92,-2.55,8).rotation.x=H;
  const mach=(x,c,label)=>{box(.9,.55,.5,PLA,x,Y+1.18,-2.15);box(.86,.04,.46,M(c),x,Y+1.47,-2.15);live(x,Y+1.2,-1.895,0,'prod',[c,'#cde'],.5,.28);box(.22,.06,.01,M('#2b2f35'),x+.28,Y+1.0,-1.895)};
  mach(-5.6,'#6aa8ff');mach(-2.4,'#ffd36a');mach(.6,'#ff7a7a');
  bench(-8.6,-3.4,.5,1.2,Y);bench(-.4,2.9,.5,1.2,Y);{const v=cyl(.28,.28,.5,GL2,-6.6,Y+1.17,.85,16);for(let i=0;i<5;i++){const b=new T.Mesh(new T.IcosahedronGeometry(.05+rnd()*.05,1),M('#d98ad0',{roughness:.6}));b.position.set(-6.6+(rnd()-.5)*.3,Y+1.0+rnd()*.35,.85+(rnd()-.5)*.3);S.add(b)}}
  rack(-8.3,Y+.9,1.0);pipettes(-.1,Y+.9,1.0);centrifuge(2.6,Y+.9,.9);flask(-4.2,Y+.9,.95,'#c8a2ff');
  bench(1.8,3.2,-6.75,-6.05,Y);monitor(2.4,Y+.9,-6.55,0,plotTex('#081420',['#7df','#fd6']),'prod');
  {const p=new T.Group();p.position.set(-8.84,Y+1.3,.9);S.add(p);box(.08,1.0,1.2,M('#596270',{roughness:.5}),0,0,0,p);for(const z of [-.35,.35]){const w=new T.Mesh(new T.TorusGeometry(.14,.025,8,20),M('#b8261d',{roughness:.4}));w.rotation.y=H;w.position.set(.08,.1,z);p.add(w)}cyl(.04,.04,1.6,STEEL,.12,.2,0,8,p).rotation.x=H;solid(-9,-8.7,.25,1.55,Y,Y+1.9)}
  for(const z of [-6.2,-.2])cyl(.09,.09,12,M('#c9ccd1',{metalness:.4,roughness:.4}),-2.8,Y+4.2,z,10).rotation.z=H;for(let i=0;i<4;i++)conduit(-8.6,-6.5+i*2.2,3,-6.5+i*2.2,Y+4.45);
  for(const [x,z] of [[-6.5,-3.8],[-2.5,-3.8],[1.5,-3.8],[-6.5,-.3],[-2.5,-.3],[1.5,-.3]])neon(x,Y+4.4,z,1.4,'x','#eaf4ff','prod',x===-2.5&&z<-1?2:0,5);
  bulk(2.9,Y+2.5,'#ff6a3a',.7,4);
  stack(2.6,-.2,3,0,Y);stool(-3.6,-1.2,Y);stool(.2,-1.2,Y);for(let i=0;i<14;i++)floorPaper(-8+rnd()*10.5,-6.5+rnd()*7.5,Y);for(let i=0;i<30;i++)leaf(-8.8+rnd()*1.5,-5.4+rnd()*5,Y);
  // ---- protein room: purification ----
  bench(7.1,9.08,-2.28,-1.65,Y);bench(8.4,9.08,-1.0,3.8,Y);bench(3.52,4.2,1.2,5.6,Y);bench(5.4,7.2,1.6,2.6,Y);bench(4.2,8.8,6.3,6.88,Y);
  {const g=new T.Group();g.position.set(8.72,Y+.9,1.0);S.add(g);box(.5,.7,.6,PLA,0,.35,0,g);for(const z of [-.18,0,.18])cyl(.025,.025,.5,GL2,-.3,.45,z,10,g);box(.02,.22,.32,M('#081420'),-.26,.55,0,g);box(.3,.08,.5,M('#d9dde2'),0,.74,0,g);for(let i=0;i<12;i++)cyl(.012,.01,.08,GL(['#bfe0f0','#ffd36a'][i%2]),.12-(i%4)*.06,.82,-.15+Math.floor(i/4)*.15,6,g)}
  live(8.45,Y+1.45,1.0,-H,'prot',['#7df','#f9a'],.3,.18);
  for(const [x,c] of [[5.8,'#6aa8ff'],[6.3,'#6aa8ff']]){box(.3,.12,.18,GL2,x,Y+.97,2.0);box(.26,.02,.12,M(c,{transparent:true,opacity:.6}),x,Y+.95,2.0)}box(.25,.12,.2,M('#2b2f35'),6.7,Y+.96,1.9);box(.1,.04,.01,new T.MeshStandardMaterial({color:'#000',emissive:'#f55',emissiveIntensity:1.2}),6.7,Y+.99,2.005);
  {box(.8,.95,.75,PLA,4.2,Y+.475,-1.7);box(.6,.03,.5,M('#9aa0a8',{metalness:.5}),4.2,Y+.97,-1.75);solid(3.8,4.6,-2.08,-1.32,Y,Y+.95,.05);aoUnder(3.8,4.6,-2.08,-1.32,Y)}
  {box(.58,2.0,1.2,PLA,8.79,Y+1.0,5.0);box(.02,1.7,1.0,GL2,8.49,Y+1.05,5.0);for(const y of [.6,1.1,1.6])box(.5,.02,1.0,STEEL,8.79,Y+y,5.0);for(let i=0;i<9;i++)box(.12,.16,.12,M(['#dfe8f2','#f2e8dc'][i%2]),8.7,Y+.7+Math.floor(i/3)*.5,4.6+(i%3)*.4);solid(8.5,9.08,4.4,5.6,Y,Y+2,.05);lamp(8.6,Y+1.5,5,'#bfe6ff',.5,2,'prot')}
  monitor(5.0,Y+.9,6.75,PI,plotTex('#0a0f18',['#6f8']),'prot');box(.4,.02,.25,M('#2b2f35'),5.0,Y+.91,6.45);binder(7.2,Y+.9,6.7,5);rack(6.7,Y+.9,6.6);
  iceBucket(3.85,Y+.9,3.9);balance(3.85,Y+.9,5.2);flask(7.1,Y+.9,-1.95,'#ffd36a');pipettes(8.75,Y+.9,-.1);
  for(const [x,z] of [[5,0],[7.6,0],[5,4.2],[7.6,4.2]])neon(x,Y+3.15,z,1.2,'x','#eaf4ff','prot',x===7.6&&z>2?1:0,4);
  lamp(6.2,Y+2.4,-2.3,'#ff9a4a',.6,3,'always');stool(6.3,3.2,Y);officeChair(5.0,5.9,0,Y);for(let i=0;i<8;i++)floorPaper(4+rnd()*4.6,-1.8+rnd()*7.6,Y);
  // ---- instrument hall: NMR magnet, cryo-EM, X-ray, mass spectrometer ----
  {const x=-6.6,z=4.6;box(2.2,.1,2.2,M('#9aa0a8'),x,Y+.05,z);lathe([[0,0],[.85,0],[.88,.05],[.88,1.8],[.85,1.85],[.3,1.9],[0,1.9]],M('#e8eaee',{roughness:.3}),x,Y+.1,z,32);
   cyl(.18,.18,.04,M('#2b2f35'),x,Y+2.02,z,16);box(.2,.08,.02,new T.MeshStandardMaterial({color:'#000',emissive:'#4af',emissiveIntensity:1.5}),x,Y+1.4,z+.885);solid(x-.88,x+.88,z-.88,z+.88,Y,Y+2.0);
   stand(-5.75,-5.1,4.1,5.1,Y,1.6,TM(TX.steel,'#aeb4ba',{roughness:.5,metalness:.3}));stand(-5.1,-4.4,4.2,5.0,Y,1.15,TM(TX.metal,'#c9d2d9',{roughness:.55}));crate(-4.1,4.6,.55,.5,.55,Y);solid(-4.38,-3.82,4.32,4.88,Y,Y+.5);lamp(x,Y+1.3,z+1.2,'#4af',.5,2.5,'always')}
  {box(1.8,2.9,1.5,PLA,-2.7,Y+1.45,6.15);box(.9,1.4,.02,GL2,-2.7,Y+1.6,5.39);cyl(.22,.3,1.2,M('#c9ccd1',{metalness:.4,roughness:.3}),-2.7,Y+1.4,6.1,16);solid(-3.6,-1.8,5.4,6.9,Y,Y+2.9,.05);aoUnder(-3.6,-1.8,5.4,6.9,Y)}
  bench(-1.4,.6,6.2,6.88,Y,.76);monitor(-1.0,Y+.76,6.65,PI,plotTex('#06121e',['#9cf']),'instr');monitor(-.2,Y+.76,6.65,PI,texOf(128,80,(g,w,h)=>{g.fillStyle='#050810';g.fillRect(0,0,w,h);for(let i=0;i<160;i++){g.fillStyle=`rgba(200,220,255,${Math.random()*.5})`;g.beginPath();g.arc(Math.random()*w,Math.random()*h,1+Math.random()*2,0,7);g.fill()}}),'instr');officeChair(-.6,5.7,PI,Y);
  {box(1.1,1.9,.9,M('#dfe3e6',{roughness:.35}),1.7,Y+.95,6.35);box(.7,.8,.02,GL2,1.7,Y+1.1,5.89);cyl(.06,.06,.3,M('#c9a227',{metalness:.6}),1.7,Y+1.1,6.2,10).rotation.x=H;box(.2,.2,.04,new T.MeshStandardMaterial({color:'#000',emissive:'#fc3',emissiveIntensity:1}),1.3,Y+1.75,5.88);solid(1.15,2.25,5.9,6.8,Y,Y+1.9,.05)}
  {box(.6,1.0,.5,M('#e2e5e8',{roughness:.4}),2.95,Y+.5,2.3);for(let i=0;i<3;i++)box(.56,.02,.46,M('#9aa0a8'),2.95,Y+.3+i*.3,2.3);box(.78,.9,1.8,M('#dfe3e6',{roughness:.35}),2.89,Y+.45,3.6);box(.02,.25,.5,M('#081420'),2.49,Y+.7,3.6);live(2.48,Y+.7,3.6,-H,'instr',['#f9a','#7df'],.45,.22);solid(2.5,3.28,2.05,4.5,Y,Y+1.0,.05);aoUnder(2.5,3.28,2.05,4.5,Y)}
  for(const [x,z] of [[-6.2,3],[-2.2,3],[1.4,3],[-2.2,5.4]])neon(x,Y+4.0,z,1.4,'x','#eaf4ff','instr',x===1.4?3:0,5);stack(-8.3,2.4,2,0,Y);for(let i=0;i<8;i++)floorPaper(-8+rnd()*10,2+rnd()*4.6,Y);
  // ---- technical room (basement): pipes, boiler, cabinets ----
  flat(9.2,16.2,-3,4.2,B+.002,TM(TX.concrete,'#8e8b84',{roughness:.95}));flat(9.2,16.2,4.2,7,B+.002,TM(TX.concrete,'#8a877f',{roughness:.95}));flat(14.8,15.8,-3.3,-2.7,B+.003,TM(TX.concrete,'#8e8b84'));flat(10.2,11.2,3.9,4.5,B+.003,TM(TX.concrete,'#8e8b84'));
  bench(9.32,10.0,-2.6,1.6,B);bench(12.0,13.6,-2.88,-2.25,B);bench(11.6,13.2,.6,1.3,B);
  {lathe([[0,0],[.7,0],[.72,.1],[.72,1.8],[.5,2.0],[0,2.0]],TM(TX.metal,'#b9c2ca',{roughness:.6}),13.6,B,2.4,24);cyl(.1,.1,1,M('#c9ccd1',{metalness:.4}),13.6,B+2.5,2.4,10);box(.3,.3,.05,PLA,13.6,B+1.2,1.66);solid(12.88,14.32,1.68,3.12,B,B+2.0,.05);
   const w=new T.Mesh(new T.TorusGeometry(.16,.03,8,20),M('#b8261d',{roughness:.4}));w.position.set(12.85,B+1.1,2.4);w.rotation.y=H;S.add(w)}
  for(const z of [-1.5,-.8,-.1,.6])box(.55,2.0,.6,TM(TX.metal,'#c9d2d9',{roughness:.55}),15.8,B+1.0,z);solid(15.5,16.08,-1.8,.9,B,B+2.0,.05);for(const z of [-1.5,-.8,-.1,.6]){box(.01,.12,.06,new T.MeshStandardMaterial({color:'#000',emissive:['#4f9','#f44','#fd6','#4f9'][Math.round((z+1.5)/.7)],emissiveIntensity:1.2}),15.51,B+1.6,z);box(.02,.1,.03,M('#cfd4da',{metalness:.85,roughness:.2}),15.51,B+1.0,z+.2)}
  box(.06,.9,1.3,M('#596270'),13.5,B+1.4,4.04);live(13.5,B+1.5,4.0,PI,'tech',['#5f9','#fd6','#f66'],.9,.45);
  live(12.8,B+1.25,-2.6,0,'tech',['#7df'],.4,.25);box(.5,.32,.04,M('#2b2f35'),12.8,B+1.25,-2.64);
  for(let i=0;i<5;i++)cyl(.07+i*.01,.07+i*.01,7,M(['#c9ccd1','#b8261d','#3d7bd0','#c9ccd1','#7a8a3a'][i],{roughness:.5,metalness:.3}),12.7,B+2.7-i*.03,-2.3+i*.5,10).rotation.z=H;for(let i=0;i<3;i++)conduit(9.4,-2.8+i*3,16,-2.8+i*3,B+2.9);
  for(let i=0;i<6;i++){const p=new T.Mesh(new T.CircleGeometry(.2+rnd()*.5,10),M('#1a2a33',{transparent:true,opacity:.55,roughness:.05}));p.rotation.x=-H;p.position.set(10+rnd()*5.5,B+.004,-2.4+rnd()*6);S.add(p)}
  extinguisher(14.4,B,-2.6);stack(15.0,1.9,2,.3,B);cart(11.2,-1.4,.4);
  [[11,-1],[14,-1],[12.5,2.5]].forEach(([x,z],i)=>neon(x,B+2.9,z,1.2,'x','#eaf4ff','tech',i===2?2:0,4));lamp(13.2,B+2.5,-1.4,'#ff9a4a',.7,2.6,'always');box(.2,.1,.08,new T.MeshStandardMaterial({color:'#000',emissive:'#ff9a4a',emissiveIntensity:2}),13.2,B+2.75,-1.4);
  // ---- archive (basement, low, abandoned) ----
  for(let i=0;i<4;i++){const x=10.4+i*1.45;stand(x-.6,x+.6,6.4,6.88,B,1.8,TM(TX.steel,'#b4bac0',{roughness:.6,metalness:.2}));for(let k=0;k<3;k++){box(1.1,.02,.46,STEEL,x,B+.45+k*.55,6.64);for(let j=0;j<3;j++)crate(x-.36+j*.36,6.64,.3,.25,.38,B+.46+k*.55,rnd()*.2)}}
  bench(12.6,14.2,4.4,5.0,B);bench(9.5,10.1,5.0,6.6,B);box(.3,.02,.22,M('#2b2f35'),9.8,B+.91,5.8);box(.3,.2,.02,M('#2b2f35'),9.95,B+1.0,5.8).rotation.y=H;
  {box(.55,1.8,.6,TM(TX.metal,'#8f9aa3',{roughness:.6}),15.8,B+.9,5.6);solid(15.5,16.08,5.3,5.9,B,B+1.8,.05);box(.005,1.7,.006,M('#1e2228'),15.52,B+.9,5.6)}
  for(let i=0;i<3;i++){box(.5,1.3,.6,TM(TX.metal,'#a9b2b9',{roughness:.6}),15.8,B+.65,4.7-i*0+0);}solid(15.5,16.08,4.4,5.0,B,B+1.3,.05);
  for(let i=0;i<18;i++)floorPaper(9.6+rnd()*6,4.5+rnd()*1.8,B);for(let i=0;i<40;i++)leaf(15+rnd()*1,4.4+rnd()*2.4,B);stack(14.8,6.0,2,.4,B);
  neon(12.8,B+2.05,5.4,1.2,'x','#dfefff','always',3,1.8);lamp(9.8,B+1.4,5.8,'#6af',.4,1.8,'always');
  {const v=[];for(let k=0;k<6;k++)v.push([16.15,B+2.0-k*.3,4.6+Math.sin(k)*.3]);}
 }

 // ================= LOT 3: greenhouse (outside, north), animal facility and exam hall (basement under the main lab) =================
 {const B=-4,GL3=new T.MeshStandardMaterial({color:'#cfe6ee',transparent:true,opacity:.16,roughness:.05,depthWrite:false,side:T.DoubleSide}),FR=M('#e9ece8',{roughness:.5,metalness:.2});
  const live=(x,y,z,ry,grp,cols,w=.5,h=.3)=>screen(w,h,plotTex('#06121e',cols),x,y,z,ry,grp);
  const stand3=(x0,x1,z0,z1,y,h,mat)=>{box(x1-x0,h,z1-z0,mat,(x0+x1)/2,y+h/2,(z0+z1)/2);solid(x0,x1,z0,z1,y,y+h);aoUnder(x0,x1,z0,z1,y,.1)};
  const table=(x0,x1,z0,z1,h=.85)=>{box(x1-x0,.05,z1-z0,TM(TX.wood,'#9a7a56'),(x0+x1)/2,h-.025,(z0+z1)/2);for(const [x,z] of [[x0+.05,z0+.05],[x1-.05,z0+.05],[x0+.05,z1-.05],[x1-.05,z1-.05]])box(.05,h-.05,.05,STEEL,x,(h-.05)/2,z);solid(x0,x1,z0,z1,0,h);aoUnder(x0,x1,z0,z1,.03,.12)};
  const pot=(x,z,y=.85,big=false)=>{const r=big?.16:.09;lathe([[0,0],[r*.8,0],[r,r*1.6],[r*1.05,r*1.7],[0,r*1.7]],M('#a5583a',{roughness:.8}),x,y,z,12);const n=big?9:5;for(let i=0;i<n;i++){const l=new T.Mesh(new T.PlaneGeometry(big?.16:.09,big?.11:.06),i%2?LEAF:LEAF2);l.position.set(x+(rnd()-.5)*r*1.6,y+r*1.7+.02+rnd()*(big?.35:.12),z+(rnd()-.5)*r*1.6);l.rotation.set(-1+rnd()*.6,rnd()*6,0);S.add(l)}};
  // ---- path from the emergency exit to the greenhouse ----
  flat(-.9,.9,-15,-7.2,.012,TM(TX.concrete,'#8a877f',{roughness:1}));for(let z=-8;z>-15;z-=.9)box(.22,.03,.12,M('#6d6a63'),(rnd()-.5)*1.4,.02,z);lampPost(1.5,-11.2);
  // ---- the greenhouse: low concrete curb, white frame, glass walls and gable roof ----
  flat(-5,5,-23,-15,.031,tileMat(10,8));
  const curb=(x0,x1,z0,z1)=>{box(x1-x0,.4,z1-z0,CONC,(x0+x1)/2,.2,(z0+z1)/2)};
  curb(-5,5,-23.1,-22.9);curb(-5.1,-4.9,-23,-15);curb(4.9,5.1,-23,-15);curb(-5,-.8,-15.1,-14.9);curb(.8,5,-15.1,-14.9);
  solid(-5.1,5.1,-23.15,-22.85,0,3);solid(-5.15,-4.85,-23,-15,0,3);solid(4.85,5.15,-23,-15,0,3);solid(-5.1,-.8,-15.15,-14.85,0,3);solid(.8,5.1,-15.15,-14.85,0,3);
  const GHG=new T.MeshStandardMaterial({map:dirtTex(false),transparent:true,roughness:.35,depthWrite:false,side:T.DoubleSide});box(9.8,2.6,.02,GHG,0,1.7,-23);box(.02,2.6,8,GHG,-5,1.7,-19);box(.02,2.6,8,GHG,5,1.7,-19);box(4.2,2.6,.02,GHG,-2.9,1.7,-15);box(4.2,2.6,.02,GHG,2.9,1.7,-15);box(1.6,.6,.02,GHG,0,2.7,-15);
  for(let x=-5;x<=5.01;x+=2){box(.07,3,.07,FR,x,1.5,-23);box(.07,3,.07,FR,x,1.5,-15)}for(let z=-23;z<=-14.99;z+=2){box(.07,3,.07,FR,-5,1.5,z);box(.07,3,.07,FR,5,1.5,z)}
  for(const z of [-23,-15])box(10.1,.08,.08,FR,0,3,z);for(const x of [-5,5])box(.08,.08,8.1,FR,x,3,-19);box(.06,.06,1.6,FR,-.8,1.2,-15);box(.06,.06,1.6,FR,.8,1.2,-15);box(1.66,.06,.06,FR,0,2.4,-15);
  {const a=Math.atan2(1.2,5),Lr=Math.hypot(5,1.2);for(const sgn of [-1,1]){const r=box(Lr,.02,8.1,GHG,sgn*2.5,3.6,-19);r.rotation.z=-sgn*a;for(let z=-23;z<=-14.99;z+=2){const b=box(Lr,.06,.06,FR,sgn*2.5,3.62,z);b.rotation.z=-sgn*a}}box(.1,.1,8.1,FR,0,4.2,-19);
   const tri=new T.Shape([new T.Vector2(-5,0),new T.Vector2(5,0),new T.Vector2(0,1.2)]);for(const z of [-23,-15]){const m=new T.Mesh(new T.ShapeGeometry(tri),GHG);m.position.set(0,3,z);S.add(m)}}
  // tables, pots, the RHIZA line under grow lights, the console
  table(-4.3,-2.3,-22,-16.5);table(2.3,4.3,-22,-16.5);for(let z=-21.7;z<-16.7;z+=.45){pot(-4.0,z);pot(-2.6,z+.2);pot(4.0,z+.1);pot(2.6,z)}
  for(let z=-21.6;z<-16.8;z+=1.2){box(1.9,.04,.08,new T.MeshStandardMaterial({color:'#000',emissive:'#c86bff',emissiveIntensity:1.3}),-3.3,1.9,z);box(1.9,.04,.08,new T.MeshStandardMaterial({color:'#000',emissive:'#c86bff',emissiveIntensity:1.3}),3.3,1.9,z)}
  for(const x of [-3.3,3.3])for(const z of [-21,-17.6]){box(.03,1.05,.03,STEEL,x-.9,1.37,z);box(.03,1.05,.03,STEEL,x+.9,1.37,z)}
  {stand3(-1.8,1.8,-22.85,-22.2,.03,1.4,M('#e2e5e8',{roughness:.4}));box(3.4,1.0,.02,GL3,0,.9,-22.18);for(let i=0;i<7;i++)pot(-1.5+i*.5,-22.5,.45,true);box(3.4,.04,.08,new T.MeshStandardMaterial({color:'#000',emissive:'#c86bff',emissiveIntensity:2}),0,1.38,-22.5)}
  table(-1.7,1.7,-21.65,-21.05,.85);monitor(0,.85,-21.5,0,plotTex('#0b1208',['#9f6','#c8f']),'green');box(.3,.02,.2,M('#2b2f35'),-.5,.86,-21.2);
  table(-4.85,-3.5,-15.75,-15.2,.85);box(.04,.5,.4,M('#596270'),-4.83,1.3,-15.5);
  {stand3(4.2,4.85,-16.4,-15.3,.03,1.42,TM(TX.metal,'#c9d2d9',{roughness:.55}));for(let i=0;i<3;i++)box(.02,.36,.9,M('#9aa0a8'),4.19,.3+i*.45,-15.85);crate(2.85,-15.95,.5,.45,.45,.03);solid(2.6,3.1,-16.18,-15.72,.03,.48)}
  pcr(3.3,.85,-18.6,'green',-H);box(.3,.08,.2,GL3,3.6,.9,-19.3);box(.22,.12,.18,M('#2b2f35'),3.6,.91,-19.65);for(let i=0;i<6;i++)cyl(.045,.045,.012,M('#e8e2c8',{transparent:true,opacity:.7}),-3.5+(i%3)*.16,.86,-20.3-Math.floor(i/3)*.18,16);
  monitor(-3.0,.85,-18.0,H,plotTex('#0a0f18',['#fd6','#7df']),'green');
  for(let i=0;i<22;i++)leaf(-4.5+rnd()*9,-22.5+rnd()*7,.03);stool(1.0,-19.6,.03);
  [[-3.3,-19.2],[3.3,-19.2],[0,-17]].forEach(([x,z],i)=>lamp(x,1.6,z,'#d488ff',i===2?.6:1.2,4,'always',i===2?1:0));[[-2,-18],[2,-20]].forEach(([x,z])=>lamp(x,2.8,z,'#fff2dd',1.4,6,'green'));
  // ---- animal facility: cage racks, fish rack, culture hood, incubator, red night light ----
  flat(.4,9.2,-2,7,B+.002,tileMat(8.8,9));flat(-9,.4,-7,7,B+.002,tileMat(9.4,14));flat(8.8,9.6,2.4,3.6,B+.003,tileMat(.8,1.2));flat(.1,.7,2.4,3.6,B+.003,tileMat(.6,1.2));
  for(const x0 of [1.2,5.2]){stand3(x0,x0+3,-1.88,-1.35,B,1.9,TM(TX.steel,'#c4c9ce',{roughness:.5,metalness:.2}));for(let r=0;r<4;r++)for(let c=0;c<5;c++){box(.5,.3,.02,GL3,x0+.32+c*.59,B+.3+r*.44,-1.34);box(.04,.1,.04,M('#bfe0f0',{transparent:true,opacity:.6}),x0+.45+c*.59,B+.48+r*.44,-1.33)}}
  live(2.7,B+1.75,-1.33,0,'anim',['#5f9'],.5,.18);live(6.7,B+1.75,-1.33,0,'anim',['#fd6'],.5,.18);
  {stand3(1.2,5.2,6.3,6.88,B,1.8,TM(TX.steel,'#c4c9ce',{roughness:.5,metalness:.2}));for(let r=0;r<3;r++)for(let c=0;c<6;c++)box(.55,.32,.02,new T.MeshStandardMaterial({color:'#6ab4e8',transparent:true,opacity:.35,roughness:.05}),1.55+c*.65,B+.35+r*.5,6.28);box(4,.03,.05,new T.MeshStandardMaterial({color:'#000',emissive:'#bfe6ff',emissiveIntensity:1}),3.2,B+1.82,6.3)}
  {stand3(.52,1.45,-.9,1.5,B,.9,M('#e2e5e8',{roughness:.4}));box(.9,1.2,2.4,M('#e8eaee',{roughness:.35}),.98,B+1.5,.3);box(.02,.6,2.2,GL3,1.44,B+1.3,.3);box(.02,.04,2.1,new T.MeshStandardMaterial({color:'#000',emissive:'#eef6ff',emissiveIntensity:.8}),1.42,B+1.95,.3)}
  {stand3(.52,1.25,4.2,5.2,B,1.8,M('#e8eaee',{roughness:.35}));box(.02,.12,.3,M('#081420'),1.26,B+1.5,4.7);cyl(.28,.28,.9,TM(TX.steel,'#cfd4d8',{roughness:.4,metalness:.3}),1.2,B+.45,5.9,16);solid(.9,1.5,5.6,6.2,B,B+.9)}
  bench(3.2,6.4,2.2,3.2,B);scope2(5.0,2.4,0,B+.9);for(let i=0;i<8;i++)cyl(.04,.04,.012,M('#e8e2c8',{transparent:true,opacity:.7}),5.6+(i%4)*.1,B+.91,2.95-Math.floor(i/4)*.12,14);rack(3.6,B+.9,3.0);
  box(.5,.7,.02,M('#f2efe6'),3.2,B+1.6,6.87);officeChair(4.4,3.8,PI,B);
  for(const [x,z] of [[2.6,.8],[6.4,.8],[4.6,4.8]])neon(x,B+2.75,z,1.2,'x','#eaf4ff','anim',x===6.4?2:0,3.5);[[3,2],[7,4.5]].forEach(([x,z])=>{lamp(x,B+2.5,z,'#ff3a24',.9,4,'always');box(.16,.06,.06,new T.MeshStandardMaterial({color:'#000',emissive:'#ff2a1a',emissiveIntensity:2}),x,B+2.75,z)});
  // ---- exam hall: rows of desks, blackboard, examiner's desk ----
  for(let r=0;r<5;r++)for(let c=0;c<4;c++){const x=-5.6+r*1.35,z=-4.2+c*2.6;box(.6,.03,.5,TM(TX.wood,'#b89a74'),x,B+.75,z);for(const [dx,dz] of [[-.27,-.22],[.27,-.22],[-.27,.22],[.27,.22]])box(.03,.74,.03,STEEL,x+dx,B+.37,z+dz);solid(x-.3,x+.3,z-.25,z+.25,B,B+.76);box(.4,.04,.4,M('#3a3f48'),x+.5,B+.45,z);box(.04,.4,.4,M('#3a3f48'),x+.72,B+.65,z);if(rnd()<.4)floorPaper(x+(rnd()-.5)*.4,z+.3,B)}
  stand3(-8.4,-7.0,-1.0,1.0,B,.9,TM(TX.wood,'#9a7a56'));box(.03,1.2,4,M('#1e2a22',{roughness:.9}),-8.87,B+1.7,0);
  screen(1.9,.6,texOf(256,80,(g,w,h)=>{g.fillStyle='#1e2a22';g.fillRect(0,0,w,h);g.fillStyle='#e8efe8';g.font='20px monospace';g.fillText('BIO-205 · final exam',8,30);g.font='14px monospace';g.fillText('22.01.2027 · 25 MCQ · 25 T/F · 1 open',8,58)},false),-8.85,B+1.9,0,H,'always');
  {const c=cyl(.18,.18,.03,M('#f2efe6'),-1.2,B+2.6,6.86,20);c.rotation.x=H}
  for(const [x,z] of [[-6,-3],[-6,3],[-2.4,-3],[-2.4,3]])neon(x,B+3.35,z,1.4,'x','#eaf4ff','exam',x===-2.4&&z>0?3:0,4);lamp(-7.6,B+2.6,0,'#ffe0a8',.7,4,'always',1);
 }
 {const RF=TM(TX.concrete,'#8d8a83',{roughness:1});for(const r of Object.values(ROOMS)){const top=r.y+r.h;box(r.x1-r.x0,.22,r.z1-r.z0,RF,(r.x0+r.x1)/2,top+.135,(r.z0+r.z1)/2)}
  // a small courtyard between the stair tower and the cloning room
  lampPost(11.2,-2);for(let i=0;i<14;i++){const x=9.6+rnd()*6.2,z=-2.8+rnd()*1.6,r=.2+rnd()*.35,b=new T.Mesh(new T.IcosahedronGeometry(r,1),[M('#1f4a2b',{flatShading:true}),M('#2c5e34',{flatShading:true})][i%2]);b.position.set(x,r*.5,z);b.scale.y=.7;S.add(b)}}
 // ---------------- doors ----------------
 const doorObj={};for(const [id,d] of Object.entries(DOORS)){const g=new T.Group();g.position.set(d.x,d.y,d.z);S.add(g);const mat=id==='d_exit'?new T.MeshStandardMaterial({color:'#bcd8e6',transparent:true,opacity:.35,roughness:.1}):M('#c8ced4',{metalness:.35,roughness:.35});
  const hw=d.w/2,exit=id==='d_exit',LEAFM=TM(TX.steel,'#e2e6ea',{roughness:.5,metalness:.15}),KICK=TM(TX.steel,'#d0d5da',{roughness:.35,metalness:.35}),HND=M('#d9dde2',{roughness:.2,metalness:.85}),FROST=new T.MeshStandardMaterial({color:'#d7e6ee',transparent:true,opacity:.6,roughness:.35,metalness:.05}),GL2=new T.MeshStandardMaterial({color:'#a9c6d4',transparent:true,opacity:.2,roughness:.04,metalness:.1,depthWrite:false}),ALU=M('#b9bec4',{roughness:.3,metalness:.8});
  const leaf=side=>{const lg=new T.Group();if(d.axis==='z')lg.rotation.y=Math.PI/2;const inner=side<0?1:-1;
   if(exit){for(const y of [.03,2.32])box(hw,.06,.07,ALU,0,y,0,lg);for(const x of [-hw/2+.03,hw/2-.03])box(.06,2.35,.07,ALU,x,1.175,0,lg);box(hw-.1,2.22,.015,GL2,0,1.175,0,lg);box(hw-.18,.05,.1,HND,0,1.0,0,lg)}
   else{box(hw-.02,2.33,.05,LEAFM,0,1.175,0,lg);box(.3,.55,.06,FROST,inner*(hw/2-.3),1.55,0,lg);for(const y of [1.27,1.83])box(.34,.03,.065,ALU,inner*(hw/2-.3),y,0,lg);for(const x of [-.17,.17])box(.03,.59,.065,ALU,inner*(hw/2-.3)+x,1.55,0,lg);box(hw-.08,.24,.06,KICK,0,.14,0,lg);for(const zz of [-.05,.05])box(.03,.36,.03,HND,inner*(hw/2-.07),1.05,zz,lg)}
   g.add(lg);return lg};
  const L=leaf(-1),Rr=leaf(1);if(d.axis==='x'){L.position.x=-d.w/4;Rr.position.x=d.w/4}else{L.position.z=-d.w/4;Rr.position.z=d.w/4}
  doorObj[id]={g,L,Rr,d,open:0,v:0}}
 // ---------------- greenery: lianas and ivy ----------------
 const liana=(pts)=>{const curve=new T.CatmullRomCurve3(pts.map(p=>new T.Vector3(...p)));S.add(new T.Mesh(new T.TubeGeometry(curve,28,.022,6),BARKV));
  {const c2=new T.CatmullRomCurve3(curve.getPoints(6).map((p,i)=>p.clone().add(new T.Vector3(Math.sin(i*1.7)*.05,0,Math.cos(i*1.3)*.05))));S.add(new T.Mesh(new T.TubeGeometry(c2,20,.01,5),BARKV))}
  for(let i=0;i<40;i++){const t=Math.pow(rnd(),.8),p=curve.getPoint(t),sz=.11+rnd()*.08,l=new T.Mesh(new T.PlaneGeometry(sz,sz),i%3?LEAF:LEAF2);l.position.copy(p).add(new T.Vector3((rnd()-.5)*.14,(rnd()-.5)*.06,(rnd()-.5)*.14));l.rotation.set(-.6+rnd()*1.2,rnd()*6.3,(rnd()-.5)*.8);S.add(l)}};
 liana([[-8.8,5,-4.6],[-8.7,3.6,-4.3],[-8.75,2.4,-4.5],[-8.7,1.4,-4.2]]);liana([[-8.8,5,3.5],[-8.6,3.9,3.2],[-8.7,3,3.5]]);liana([[-3,5,-6.8],[-2.8,3.7,-6.7],[-2.5,2.9,-6.8]]);liana([[2.6,5,-6.8],[2.4,3.5,-6.7],[2.7,2.6,-6.8],[2.5,1.8,-6.75]]);liana([[-1.5,5,-1.2],[-1.3,3.8,-1],[-1.5,3.2,-.8]]);liana([[13,3.2,-6.9],[12.8,1.2,-6.8],[13.2,-.6,-6.9],[12.9,-2,-6.85]]);liana([[16.9,3.1,3],[16.8,2.2,2.6],[16.85,1.4,3.1]]);
 const ivy=(x,y,z,ry,n,spread=1.2)=>{for(let i=0;i<n;i++){const l=new T.Mesh(new T.PlaneGeometry(.16,.16),i%3?LEAF:LEAF2);l.position.set(x+(ry?0:(rnd()-.5)*spread),y+(rnd()-.5)*1.1,z+(ry?(rnd()-.5)*spread:0));l.rotation.y=ry;l.rotation.z=rnd()*3;S.add(l)}};
 {// more overgrowth: lianas from the ceiling, ivy up the walls, fallen ceiling tiles, debris
  const R=rnd;for(const [x,z] of [[-6.5,-1.5],[-4.8,2.2],[-2.2,-4.2],[-.6,3.4],[1.8,-1.2],[3.6,4.6],[5.4,-3.6],[6.8,1.4],[-7.6,4.8],[-3.4,6.2],[2.6,6.3],[7.8,-5.8],[-5.6,-6.1],[.4,-6.2]]){const h=1.6+R()*1.9,pts=[[x,5,z]];for(let k=1;k<=4;k++)pts.push([x+(R()-.5)*.5,5-h*k/4,z+(R()-.5)*.5]);liana(pts)}
  for(const [x,y,z,ry,n] of [[-5,4.3,-6.87,0,60],[4.6,4.3,-6.87,0,50],[0,3.8,-6.87,0,40],[-8.86,2.8,5.6,Math.PI/2,80],[-8.86,1.2,-5.6,Math.PI/2,50],[-6.5,3.2,6.87,Math.PI,70],[5.8,2.2,6.87,Math.PI,60],[8.86,3.4,-1.2,-Math.PI/2,60],[8.86,1.0,1.6,-Math.PI/2,40]])ivy(x,y,z,ry,n,2.4);
  for(const [x,z] of [[-2.8,-3.4],[3.2,1.9],[-6.2,1.1]]){const t=box(.6,.02,.6,TM(TX.ceil,'#d9d6cc'),x,.03,z);t.rotation.set((R()-.5)*.25,R()*3,(R()-.5)*.25);box(.6,.02,.6,M('#07080b',{roughness:1}),x+(R()-.5)*.3,4.99,z+(R()-.5)*.3)}
  for(let i=0;i<60;i++)leaf(-8.5+R()*17,-6.5+R()*13,0);for(let i=0;i<10;i++)floorPaper(-8+R()*16,-6+R()*12,0);
  for(let i=0;i<25;i++){const g=new T.Mesh(new T.PlaneGeometry(.03+R()*.05,.02+R()*.04),M('#cfe6f2',{transparent:true,opacity:.5,roughness:.05,side:T.DoubleSide}));g.rotation.x=-Math.PI/2;g.rotation.z=R()*6;g.position.set(6.2+R()*1.2,.006,-1.8+R()*1.2);S.add(g)}
  {const c=cyl(.012,.012,1.6,M('#1e2228'),-1.2,4.2,1.9,6);c.rotation.z=.25}}
 ivy(-8.98,4,-5.6,Math.PI/2,70);ivy(-7.6,4.2,-6.97,0,70);ivy(7.8,4.2,-6.97,0,50);ivy(13,1.5,-6.97,0,60,2);ivy(16.98,2.5,5.8,-Math.PI/2,40);ivy(22.98,-2.5,-2.4,-Math.PI/2,25,.8);// roots in the cold room: the forest got here too
 // ---- things that change as the story moves on (hidden until their event) ----
 const GROW={A:new T.Group(),B:new T.Group(),F:new T.Group()};for(const k in GROW){GROW[k].visible=false;GROW[k].userData.dyn=1;GROW[k].userData.noHit=1;S.add(GROW[k])}
 const vineIn=(grp,pts,thick=.03,n=40)=>{const curve=new T.CatmullRomCurve3(pts.map(p=>new T.Vector3(...p)));grp.add(new T.Mesh(new T.TubeGeometry(curve,40,thick,6),BARKV));for(let i=0;i<n*1.3;i++){const p=curve.getPoint(rnd()),l=new T.Mesh(new T.PlaneGeometry(.15,.15),rnd()<.5?LEAF:LEAF2);l.position.copy(p).add(new T.Vector3((rnd()-.5)*.12,(rnd()-.5)*.12,(rnd()-.5)*.12));l.rotation.set(rnd()*3,rnd()*3,rnd()*3);grp.add(l)}};
 vineIn(GROW.A,[[8.85,0,3.9],[8.86,1,4.1],[8.84,2.3,4.2],[8.86,2.6,4.9],[8.84,2.3,5.6],[8.85,1.2,5.8],[8.86,.2,6]]);vineIn(GROW.A,[[8.84,4.9,4.6],[8.86,3.6,4.8],[8.85,2.7,5.1]]);vineIn(GROW.A,[[7.6,.01,4.4],[8.3,.02,4.8],[8.85,.3,5]],.025,20);
 GROW.C=new T.Group();GROW.C.visible=false;GROW.C.userData.dyn=1;GROW.C.userData.noHit=1;S.add(GROW.C);vineIn(GROW.C,[[17.2,6.2,-1.0],[17.0,5.2,-.9],[17.4,4.4,-.7],[17.1,3.62,-.4],[16.4,3.62,.2]],.04,60);vineIn(GROW.C,[[16.6,5.8,-.95],[16.2,4.8,-.9],[16.5,3.9,-.92]],.03,30);
 vineIn(GROW.B,[[12.4,3.1,-6.88],[12.2,1.6,-6.86],[12.6,0,-6.88],[12.1,-1.6,-6.86],[12.5,-3.4,-6.88],[13.4,-3.98,-6.4],[15,-3.98,-5.2],[16.1,-3.9,-4.4]],.035,70);vineIn(GROW.B,[[14,3,-6.9],[14.3,1,-6.88],[13.9,-1,-6.88],[14.2,-3,-6.87]],.025,40);
 {const hg=new T.Group();hg.position.set(22.17,-3.05,-6.875);hg.rotation.y=-1.75;GROW.F.add(hg);box(.05,1.88,.95,M('#f2f4f6',{roughness:.35}),0,0,.475,hg);box(.04,.5,.04,M('#cfd4da',{roughness:.2,metalness:.85}),-.04,.05,.85,hg);for(let i=0;i<5;i++)cyl(.03,.03,.11,M(['#d8ecff','#ffe0f0','#ffffff'][i%3]),21.3+rnd()*.5,-3.97,-5.4-rnd()*.8,8,GROW.F).rotation.z=Math.PI/2+rnd()}
 // fireflies
 const FN=70,fp=new Float32Array(FN*3),fc=new Float32Array(FN*3),fph=[];for(let i=0;i<FN;i++){const inside=i<12;let p;if(inside)p=[(rnd()-.5)*16,.6+rnd()*3,(rnd()-.5)*12];else{let x,z,k=0;do{x=-14+rnd()*44;z=-20+rnd()*34;k++}while(busy(x,z,.5)&&k<20);p=[x,.3+rnd()*(i%3?2.5:6),z]}fp.set(p,i*3);fph.push([rnd()*6,.3+rnd()*.7,rnd()*6])}
 const fg=new T.BufferGeometry();fg.setAttribute('position',new T.BufferAttribute(fp,3));fg.setAttribute('color',new T.BufferAttribute(fc,3));S.add(new T.Points(fg,new T.PointsMaterial({size:.07,vertexColors:true,transparent:true,blending:T.AdditiveBlending,depthWrite:false})));

 // ---------------- interactables ----------------
 const GT=(()=>{const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d'),gr=g.createRadialGradient(32,32,0,32,32,32);gr.addColorStop(0,'rgba(255,255,255,1)');gr.addColorStop(.35,'rgba(255,255,255,.35)');gr.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=gr;g.fillRect(0,0,64,64);return new T.CanvasTexture(c)})();
 class Glow extends T.Group{constructor(c,i,size=.9,flat=false){super();this.sp={material:{opacity:0,color:new T.Color()}};
   this.disc=new T.Mesh(new T.PlaneGeometry(size*1.6,size*1.6),new T.MeshBasicMaterial({map:GT,color:c,transparent:true,blending:T.AdditiveBlending,depthWrite:false,opacity:0,fog:false}));if(flat===true){this.disc.rotation.x=-Math.PI/2;this.disc.position.y=-.24}else if(flat==='wall'){this.disc.position.z=-.24}else{this.disc.rotation.x=-Math.PI/2;this.disc.position.y=-.24}this.add(this.disc);this.intensity=i}
  get intensity(){return this._i}set intensity(v){this._i=v;if(this.disc)this.disc.material.opacity=Math.min(1,v*.3)}
  get color(){const self=this;return {set(c){self.sp.material.color.set(c);if(self.disc)self.disc.material.color.set(c)}}}}
 const items=[];
 const paper=new T.MeshStandardMaterial({color:'#fffaf0',emissive:'#ffe9a8',emissiveIntensity:.45,roughness:.8,side:T.DoubleSide}),paperRead=new T.MeshStandardMaterial({color:'#f2efe6',roughness:.8,side:T.DoubleSide}),secretMat=new T.MeshStandardMaterial({color:'#d9e8c8',emissive:'#9fe07a',emissiveIntensity:.18,roughness:.9,side:T.DoubleSide});
 const linesTex=texOf(32,48,(c,w,h)=>{c.clearRect(0,0,w,h);c.fillStyle='#8a8170';for(let i=0;i<8;i++)c.fillRect(2,4+i*5,w-4-(i%3)*6,1.4)});
 const hitBox=(g,w,h,d,y=0)=>{const m=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshBasicMaterial({visible:false}));m.position.y=y;g.add(m);return m};
 const ITEMV={tube:(g,c)=>{cyl(.03,.02,.14,new T.MeshStandardMaterial({color:c,transparent:true,opacity:.85,roughness:.2}),0,.08,0,8,g);cyl(.034,.034,.03,M(c),0,.16,0,8,g)},bottle:(g,c)=>{cyl(.05,.05,.16,new T.MeshStandardMaterial({color:c,transparent:true,opacity:.85,roughness:.2}),0,.08,0,10,g);cyl(.025,.025,.04,DARK,0,.18,0,8,g)},card:(g,c)=>{box(.12,.008,.08,M(c),0,.005,0,g)},box:(g,c)=>{box(.16,.1,.12,M(c),0,.05,0,g)}};
 function addObj(o){const sp=o.pos||SPOTS[o.spot];if(!sp)return;const [x,y,z,ry,kind]=sp,g=new T.Group();g.position.set(x,y,z);g.rotation.y=ry;if(kind==='wall'&&(o.kind==='note'||o.kind==='secret'||o.kind==='clue'))g.translateZ(.014);g.userData.noHit=1;S.add(g);const it={...o,g,kind:o.kind};
  if(o.kind==='clue'){const p=new T.Mesh(new T.PlaneGeometry(.09,.09),new T.MeshStandardMaterial({color:'#ffe066',emissive:'#ffcc33',emissiveIntensity:.25,roughness:.8,side:T.DoubleSide}));if(kind==='flat'||kind==='floor'){p.rotation.x=-Math.PI/2;p.position.y=.006;p.rotation.z=rnd()}else p.position.z=.003;g.add(p);it.mesh=p;it.hit=hitBox(g,.3,.25,.3,.05)}
  else if(o.kind==='note'||o.kind==='secret'){const p=new T.Mesh(new T.PlaneGeometry(o.kind==='secret'?.18:.24,o.kind==='secret'?.22:.32),o.kind==='secret'?secretMat:o.read?paperRead:paper.clone());const ln=new T.Mesh(new T.PlaneGeometry(.17,.2),new T.MeshBasicMaterial({map:linesTex,transparent:true}));
   if(kind==='flat'||kind==='floor'){p.rotation.x=-Math.PI/2;p.position.y=.008;p.rotation.z=(rnd()-.5)*.6;ln.rotation.copy(p.rotation);ln.position.y=.01}else{ln.position.z=.002;p.rotation.z=(rnd()-.5)*.12}g.add(p,ln);it.mesh=p;
   if(o.kind==='note'){it.glow=new Glow('#ffe2a0',o.read?0:.6,.7,kind==='wall'?'wall':true);it.glow.position.set(0,kind==='wall'?0:.25,kind==='wall'?.25:0);g.add(it.glow)}it.hit=hitBox(g,.4,.3,.4,.05)}
  else if(o.kind==='lock'||o.kind==='pad'){const flat=kind==='benchlock',kp=new T.Group();g.add(kp);if(flat){kp.rotation.x=-Math.PI/2;kp.position.set(0,.03,-.02)}box(.2,.26,.06,M('#2a2e36',{roughness:.4}),0,flat?.13:.15,flat?0:0,kp);it.led=new T.Mesh(new T.BoxGeometry(.05,.05,.02),new T.MeshStandardMaterial({color:'#000',emissive:o.done?'#4f9':'#f44',emissiveIntensity:2}));it.led.position.set(0,flat?.22:.24,.035);kp.add(it.led);for(let i=0;i<9;i++)box(.04,.03,.02,M('#8a92a0'),-.05+(i%3)*.05,(flat?.05:.07)+Math.floor(i/3)*.045,.035,kp);it.glow=new Glow(o.done?'#5f9':'#f66',.45,.45,flat?true:'wall');it.glow.position.set(0,flat?.25:.15,flat?-.1:.25);g.add(it.glow);it.hit=hitBox(g,.6,.6,.4,.15)}
  else if(o.kind==='terminal'){it.hit=hitBox(g,.8,.7,.5,.35)}
  else if(o.kind==='station'){it.hit=hitBox(g,.7,.6,.6,.25);it.glow=new Glow('#8fd0ff',0,.8,true);it.glow.position.set(0,.25,.1);g.add(it.glow)}
  else if(o.kind==='item'){(ITEMV[o.look||'tube'])(g,o.color||'#ffd36a');it.glow=new Glow(o.color||'#ffd36a',.5,.5);it.glow.position.set(0,.25,0);g.add(it.glow);it.hit=hitBox(g,.35,.35,.35,.1);g.visible=!o.hidden}
  items.push(it)}
 opt.objects.forEach(addObj);

 // ---------------- sound ----------------
 const SND=(()=>{let ac=null,master=null,ambBus=null,fxBus=null,noise=null,wet=null,bed=null,rv=null,musBus=null,HR=null;const srcs=[];
  const mk=()=>{if(ac)return;try{ac=new (window.AudioContext||window.webkitAudioContext)()}catch(e){return}master=ac.createGain();master.gain.value=.9;master.connect(ac.destination);ambBus=ac.createGain();fxBus=ac.createGain();ambBus.connect(master);fxBus.connect(master);
   {const len=ac.sampleRate*2.6|0,ir=ac.createBuffer(2,len,ac.sampleRate);for(let c=0;c<2;c++){const d=ir.getChannelData(c);for(let i=0;i<len;i++){const t=i/ac.sampleRate;d[i]=(Math.random()*2-1)*Math.pow(1-i/len,2.2)*Math.exp(-t*1.6)*(t<.012?0:1)}for(const [dt,a] of [[.045,.5],[.083,.35],[.13,.25],[.19,.18]]){const k=(dt+c*.007)*ac.sampleRate|0;d[k]+=a}}
    const cv=ac.createConvolver();rv=cv;cv.buffer=ir;const hp=ac.createBiquadFilter();hp.type='highpass';hp.frequency.value=180;const lp=ac.createBiquadFilter();lp.type='lowpass';lp.frequency.value=3200;wet=ac.createGain();wet.gain.value=.55;cv.connect(hp);hp.connect(lp);lp.connect(wet);wet.connect(master);
    const sf=ac.createGain();sf.gain.value=1;fxBus.connect(sf);sf.connect(cv);const sa=ac.createGain();sa.gain.value=.35;ambBus.connect(sa);sa.connect(cv)}
   const b=ac.createBuffer(1,ac.sampleRate*2,ac.sampleRate),d=b.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;noise=b;
   const pan=(x,y,z,ref=1.2)=>{const p=ac.createPanner();p.panningModel='HRTF';p.distanceModel='inverse';p.refDistance=ref;p.rolloffFactor=1.6;p.maxDistance=30;p.positionX.value=x;p.positionY.value=y;p.positionZ.value=z;p.connect(ambBus);return p};
   const nz=(f,q,type='bandpass')=>{const s=ac.createBufferSource();s.buffer=noise;s.loop=true;const fl=ac.createBiquadFilter();fl.type=type;fl.frequency.value=f;fl.Q.value=q;s.connect(fl);s.start();return fl};
   const osc=(type,f)=>{const o=ac.createOscillator();o.type=type;o.frequency.value=f;o.start();return o};
   for(const s of (opt.sounds||SOUNDS)){const p=pan(s.x,s.y,s.z,s.ref||1.2),g=ac.createGain();g.gain.value=0;g.connect(p);let node;
    if(s.t==='hum'){const o=osc('sawtooth',s.f||55),lp=ac.createBiquadFilter();lp.type='lowpass';lp.frequency.value=220;o.connect(lp);const o2=osc('sine',(s.f||55)*2);const g2=ac.createGain();g2.gain.value=.5;o2.connect(g2);g2.connect(lp);lp.connect(g)}
    else if(s.t==='fan'){nz(420,.6,'lowpass').connect(g)}
    else if(s.t==='neon'){const o=osc('sawtooth',100),bp=ac.createBiquadFilter();bp.type='bandpass';bp.frequency.value=1200;bp.Q.value=4;o.connect(bp);bp.connect(g)}
    else if(s.t==='freezer'){const o=osc('triangle',60),lp=ac.createBiquadFilter();lp.type='lowpass';lp.frequency.value=180;o.connect(lp);lp.connect(g);nz(300,.7,'lowpass').connect(g)}
    else if(s.t==='wind'){nz(600,.5,'bandpass').connect(g)}
    else if(s.t==='crickets'){const o=osc('sine',4400),am=ac.createGain();am.gain.value=0;o.connect(am);am.connect(g);const lfo=osc('square',28),lg=ac.createGain();lg.gain.value=.5;lfo.connect(lg);lg.connect(am.gain);const slow=osc('sine',.35),sg=ac.createGain();sg.gain.value=.5;slow.connect(sg);sg.connect(am.gain)}
    else if(s.t==='drip'){s.next=0}
    srcs.push({...s,g,p})}
   bed=ac.createGain();bed.gain.value=0;bed.connect(ambBus);musBus=ac.createGain();musBus.gain.value=0;musBus.connect(master);{const ms=ac.createGain();ms.gain.value=.8;musBus.connect(ms);ms.connect(rv)}HR={nextMus:ac.currentTime+100+Math.random()*60,nextF:ac.currentTime+8,nextB:ac.currentTime+15,nextG:ac.currentTime+90+Math.random()*60,musEnd:0};
   {const v=nz(260,.5,'lowpass'),vg=ac.createGain();vg.gain.value=.05;v.connect(vg);vg.connect(bed);const v2=nz(900,.8,'bandpass'),vg2=ac.createGain();vg2.gain.value=.006;v2.connect(vg2);vg2.connect(bed);
    const lf=osc('sine',.07),lg=ac.createGain();lg.gain.value=.018;lf.connect(lg);lg.connect(vg.gain);
    const m1=osc('sawtooth',49.7),m2=osc('sawtooth',50.3),ml=ac.createBiquadFilter();ml.type='lowpass';ml.frequency.value=140;const mg=ac.createGain();mg.gain.value=.022;m1.connect(ml);m2.connect(ml);ml.connect(mg);mg.connect(bed);
    const m3=osc('sine',120),m3g=ac.createGain();m3g.gain.value=.006;m3.connect(m3g);m3g.connect(bed)}};
  let stepAcc=0,lastMat='tile',nextMach=0;
  return {
   start(){mk();if(ac&&ac.state==='suspended')ac.resume()},
   frame(dt,ppos,dir,env){if(!ac)return;const L=ac.listener,t=ac.currentTime;if(L.positionX){L.positionX.value=ppos.x;L.positionY.value=ppos.y;L.positionZ.value=ppos.z;L.forwardX.value=dir.x;L.forwardY.value=dir.y;L.forwardZ.value=dir.z;L.upX.value=0;L.upY.value=1;L.upZ.value=0}else{L.setPosition(ppos.x,ppos.y,ppos.z);L.setOrientation(dir.x,dir.y,dir.z,0,1,0)}
    const on=opt.snd();this.horror(t,on,env,ppos,dir);ambBus.gain.setTargetAtTime(on.amb?1:0,t,.3);fxBus.gain.setTargetAtTime(on.fx?1:0,t,.1);bed.gain.setTargetAtTime(ppos.y>-.5&&ppos.y<7.5&&!env.outside?1:.3,t,1.5);
    if(on.amb&&t>nextMach){nextMach=t+6+Math.random()*12;const r=Math.random(),dst=ac.createGain();dst.gain.value=.5;dst.connect(ambBus);
     if(r<.4){const o=ac.createOscillator(),gg=ac.createGain();o.type='sine';o.frequency.value=1900+Math.floor(Math.random()*3)*350;gg.gain.setValueAtTime(0,t);gg.gain.linearRampToValueAtTime(.025,t+.01);gg.gain.setValueAtTime(.025,t+.12);gg.gain.linearRampToValueAtTime(0,t+.14);o.connect(gg);gg.connect(dst);o.start(t);o.stop(t+.2)}
     else if(r<.75){const s2=ac.createBufferSource();s2.buffer=noise;const f2=ac.createBiquadFilter(),g2=ac.createGain();f2.type='bandpass';f2.frequency.value=2500;f2.Q.value=3;g2.gain.setValueAtTime(.12,t);g2.gain.exponentialRampToValueAtTime(.001,t+.03);s2.connect(f2);f2.connect(g2);g2.connect(dst);s2.start(t,Math.random(),.05)}
     else{const o=ac.createOscillator(),lp2=ac.createBiquadFilter(),gg=ac.createGain();o.type='sawtooth';o.frequency.setValueAtTime(38,t);o.frequency.linearRampToValueAtTime(58,t+1.5);lp2.type='lowpass';lp2.frequency.value=160;gg.gain.setValueAtTime(0,t);gg.gain.linearRampToValueAtTime(.05,t+1);gg.gain.setValueAtTime(.05,t+3);gg.gain.linearRampToValueAtTime(0,t+4.5);o.connect(lp2);lp2.connect(gg);gg.connect(dst);o.start(t);o.stop(t+4.6)}}
    for(const s of srcs){let v=s.v||.05;if(s.grp&&!env.power(s.grp))v*=s.off??0;if(s.t==='neon'&&s.flick)v*=env.flick(s.flick)?1:0;s.g.gain.setTargetAtTime(v,t,.08);
     if(s.t==='drip'&&t>s.next&&on.amb){s.next=t+2+Math.random()*5;const o=ac.createOscillator(),gg=ac.createGain();o.frequency.setValueAtTime(1400+Math.random()*600,t);o.frequency.exponentialRampToValueAtTime(400,t+.08);gg.gain.setValueAtTime(.15,t);gg.gain.exponentialRampToValueAtTime(.001,t+.12);o.connect(gg);gg.connect(s.p);o.start(t);o.stop(t+.15)}}},
   step(mat,vol=1){if(!ac)return;const t=ac.currentTime,s=ac.createBufferSource();s.buffer=noise;const f=ac.createBiquadFilter(),g=ac.createGain();
    const P={tile:[650,.7,.07],metal:[900,2.5,.08],concrete:[420,.6,.08],grass:[300,.5,.06]}[mat]||[600,.7,.07];f.type='lowpass';f.frequency.value=P[0]*(.85+Math.random()*.3);f.Q.value=P[1];
    g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(P[2]*vol*(.7+Math.random()*.25),t+.02);g.gain.exponentialRampToValueAtTime(.001,t+(mat==='metal'?.2:.16));s.connect(f);f.connect(g);g.connect(fxBus);s.start(t,Math.random()*1.5,.3);if(mat!=='grass'){const o=ac.createOscillator(),og=ac.createGain();o.type='sine';o.frequency.setValueAtTime(95,t);o.frequency.exponentialRampToValueAtTime(55,t+.08);og.gain.setValueAtTime(.05*vol,t);og.gain.exponentialRampToValueAtTime(.001,t+.12);o.connect(og);og.connect(fxBus);o.start(t);o.stop(t+.14)}
    if(mat==='metal'){const o=ac.createOscillator(),og=ac.createGain();o.type='sine';o.frequency.value=140+Math.random()*30;og.gain.setValueAtTime(.025*vol,t);og.gain.exponentialRampToValueAtTime(.001,t+.25);o.connect(og);og.connect(fxBus);o.start(t);o.stop(t+.3)}},
   blip(f=880,d=.08,type='square',v=.08){if(!ac)return;const t=ac.currentTime,o=ac.createOscillator(),g=ac.createGain();o.type=type;o.frequency.value=f;g.gain.setValueAtTime(v,t);g.gain.exponentialRampToValueAtTime(.001,t+d);o.connect(g);g.connect(fxBus);o.start(t);o.stop(t+d+.02)},
   door(){if(!ac)return;const t=ac.currentTime,s=ac.createBufferSource();s.buffer=noise;const f=ac.createBiquadFilter(),g=ac.createGain();f.type='lowpass';f.frequency.setValueAtTime(300,t);f.frequency.linearRampToValueAtTime(900,t+.8);g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.25,t+.1);g.gain.linearRampToValueAtTime(0,t+1);s.connect(f);f.connect(g);g.connect(fxBus);s.start(t,0,1.1)},
   power(){if(!ac)return;const t=ac.currentTime;for(let i=0;i<3;i++){const o=ac.createOscillator(),g=ac.createGain();o.type='sawtooth';o.frequency.value=60+i*30;g.gain.setValueAtTime(0,t+i*.12);g.gain.linearRampToValueAtTime(.08,t+i*.12+.02);g.gain.exponentialRampToValueAtTime(.001,t+i*.12+.4);o.connect(g);g.connect(fxBus);o.start(t+i*.12);o.stop(t+i*.12+.5)}},
   slam(){if(!ac)return;const t=ac.currentTime,s=ac.createBufferSource();s.buffer=noise;const f=ac.createBiquadFilter(),g=ac.createGain();f.type='lowpass';f.frequency.value=160;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.5,t+.01);g.gain.exponentialRampToValueAtTime(.001,t+1.2);s.connect(f);f.connect(g);g.connect(fxBus);s.start(t,0,1.3)},
   creak(){if(!ac)return;const t=ac.currentTime,o=ac.createOscillator(),g=ac.createGain(),f=ac.createBiquadFilter();o.type='sawtooth';o.frequency.setValueAtTime(90,t);o.frequency.linearRampToValueAtTime(140,t+.6);o.frequency.linearRampToValueAtTime(70,t+1.1);f.type='bandpass';f.frequency.value=700;f.Q.value=6;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.05,t+.1);g.gain.linearRampToValueAtTime(0,t+1.2);o.connect(f);f.connect(g);g.connect(fxBus);o.start(t);o.stop(t+1.3)},
   close(){try{ac&&ac.close()}catch(e){}},
   // ---------- horror kit: everything is synthesised, positioned in 3D around the player ----------
   at(x,y,z,muffle){const p=ac.createPanner();p.panningModel='HRTF';p.distanceModel='inverse';p.refDistance=2;p.rolloffFactor=1.2;p.positionX.value=x;p.positionY.value=y;p.positionZ.value=z;if(muffle){const f=ac.createBiquadFilter();f.type='lowpass';f.frequency.value=700;f.connect(p);p.connect(ambBus);return f}p.connect(ambBus);return p},
   nz(dest,t,len,type,f,q,peak,att=.005){const s=ac.createBufferSource();s.buffer=noise;const fl=ac.createBiquadFilter(),g=ac.createGain();fl.type=type;fl.frequency.value=f;fl.Q.value=q;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(peak,t+att);g.gain.exponentialRampToValueAtTime(.0008,t+len);s.connect(fl);fl.connect(g);g.connect(dest);s.start(t,Math.random()*1.5,len+.05)},
   tone(dest,t,f0,f1,len,type,peak,att=.01){const o=ac.createOscillator(),g=ac.createGain();o.type=type;o.frequency.setValueAtTime(f0,t);o.frequency.exponentialRampToValueAtTime(Math.max(20,f1),t+len);g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(peak,t+att);g.gain.exponentialRampToValueAtTime(.0008,t+len);o.connect(g);g.connect(dest);o.start(t);o.stop(t+len+.05)},
   owl(d){const t=ac.currentTime;for(const [o,l] of [[0,.35],[.55,.8]]){const os=ac.createOscillator(),g=ac.createGain(),v=ac.createOscillator(),vg=ac.createGain();os.frequency.setValueAtTime(390,t+o);os.frequency.linearRampToValueAtTime(350,t+o+l);v.frequency.value=7;vg.gain.value=6;v.connect(vg);vg.connect(os.frequency);g.gain.setValueAtTime(0,t+o);g.gain.linearRampToValueAtTime(.06,t+o+.06);g.gain.linearRampToValueAtTime(0,t+o+l);os.connect(g);g.connect(d);os.start(t+o);v.start(t+o);os.stop(t+o+l+.05);v.stop(t+o+l+.05)}},
   twig(d,loud){const t=ac.currentTime,n=1+(Math.random()*3|0);for(let i=0;i<n;i++){const tt2=t+i*(.08+Math.random()*.25);this.nz(d,tt2,.06,'bandpass',1400+Math.random()*1600,1.4,loud?.5:.25,.002);this.nz(d,tt2,.12,'lowpass',500,.7,loud?.25:.12,.002)}},
   rustle(d){const t=ac.currentTime,s=ac.createBufferSource();s.buffer=noise;s.loop=true;const f=ac.createBiquadFilter(),g=ac.createGain();f.type='bandpass';f.frequency.value=2600;f.Q.value=.6;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.05,t+.5);g.gain.linearRampToValueAtTime(.015,t+1.1);g.gain.linearRampToValueAtTime(.05,t+1.6);g.gain.linearRampToValueAtTime(0,t+2.6);s.connect(f);f.connect(g);g.connect(d);s.start(t);s.stop(t+2.7)},
   cry(d){const t=ac.currentTime;this.tone(d,t,900,520,.9,'sawtooth',.02,.15);this.tone(d,t+.05,1350,700,.8,'triangle',.015,.15)},
   groan(d){const t=ac.currentTime,o=ac.createOscillator(),g=ac.createGain(),f=ac.createBiquadFilter();o.type='sawtooth';o.frequency.setValueAtTime(55+Math.random()*20,t);o.frequency.linearRampToValueAtTime(85+Math.random()*30,t+.9);o.frequency.linearRampToValueAtTime(50,t+2.2);f.type='bandpass';f.frequency.value=380;f.Q.value=9;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.09,t+.3);g.gain.linearRampToValueAtTime(0,t+2.3);o.connect(f);f.connect(g);g.connect(d);o.start(t);o.stop(t+2.4)},
   clicks(d){const t=ac.currentTime;let tt2=t;for(let i=0;i<4+(Math.random()*7|0);i++){tt2+=.05+Math.random()*.22;this.nz(d,tt2,.025,'bandpass',3500+Math.random()*2500,6,.18,.001)}},
   knock(d){const t=ac.currentTime;for(let i=0;i<3;i++){const tt2=t+i*.38+Math.random()*.05;this.tone(d,tt2,95,60,.25,'sine',.25,.003);this.nz(d,tt2,.08,'lowpass',400,.8,.12,.002)}},
   motor(d){const t=ac.currentTime,o=ac.createOscillator(),g=ac.createGain(),f=ac.createBiquadFilter();o.type='sawtooth';o.frequency.setValueAtTime(25,t);o.frequency.linearRampToValueAtTime(75,t+1.5);o.frequency.setValueAtTime(75,t+3);o.frequency.linearRampToValueAtTime(20,t+5);f.type='lowpass';f.frequency.value=260;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.06,t+1.2);g.gain.setValueAtTime(.06,t+3.2);g.gain.linearRampToValueAtTime(0,t+5);o.connect(f);f.connect(g);g.connect(d);o.start(t);o.stop(t+5.1)},
   tap(d,hard){const t=ac.currentTime,n=hard?1:3+(Math.random()*4|0);let tt2=t;for(let i=0;i<n;i++){tt2+=hard?0:.25+Math.random()*.4;const f=2400+Math.random()*1200;this.nz(d,tt2,hard?.35:.09,'bandpass',hard?1200:f,hard?2:14,hard?.9:.35,.001);if(hard)this.tone(d,tt2,140,70,.4,'sine',.4,.002)}},
   sting(){const t=ac.currentTime,d=musBus||fxBus;const g=ac.createGain();g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.5,t+.25);g.gain.exponentialRampToValueAtTime(.001,t+2.6);g.connect(master);g.connect(rv);
    for(const f of [1180,1251,1327,1405]){const o=ac.createOscillator(),bp=ac.createBiquadFilter();o.type='sawtooth';o.frequency.setValueAtTime(f,t);o.frequency.linearRampToValueAtTime(f*1.04,t+2.5);bp.type='bandpass';bp.frequency.value=f;bp.Q.value=3;o.connect(bp);bp.connect(g);o.start(t);o.stop(t+2.7)}this.tone(fxBus,t,48,35,1.6,'sine',.5,.01)},
   clunk(on){if(!ac)return;const t=ac.currentTime;this.nz(fxBus,t,.12,'lowpass',300,1,.35,.002);if(!on)this.tone(fxBus,t,120,60,.3,'square',.04,.002)},
   buzz(){if(!ac)return;const t=ac.currentTime,o=ac.createOscillator(),g=ac.createGain();o.type='sawtooth';o.frequency.value=100;g.gain.setValueAtTime(0,t);for(let i=0;i<8;i++)g.gain.setValueAtTime(Math.random()<.5?.03:0,t+i*.06);g.gain.setValueAtTime(0,t+.5);o.connect(g);g.connect(fxBus);o.start(t);o.stop(t+.55)},
   // ---------- music: rare cues of electronic pulse, tense strings and sparse dissonant piano ----------
   music(){const t0=ac.currentTime,L=45+Math.random()*30,kind=Math.random(),out=ac.createGain();out.gain.setValueAtTime(0,t0);out.gain.linearRampToValueAtTime(1,t0+8);out.gain.setValueAtTime(1,t0+L-10);out.gain.linearRampToValueAtTime(0,t0+L);out.connect(musBus);
    const pulse=kind<.45||kind>.85,strings=kind>=.3,piano=kind>=.6;
    if(pulse){const sub=ac.createOscillator(),lp=ac.createBiquadFilter(),sg=ac.createGain();sub.type='sawtooth';sub.frequency.value=41.2;lp.type='lowpass';lp.frequency.value=110;sg.gain.value=.12;sub.connect(lp);lp.connect(sg);sg.connect(out);sub.start(t0);sub.stop(t0+L);
     for(let t=t0+2;t<t0+L-2;t+=1.18){this.tone(out,t,62,38,.5,'sine',.55,.004);if(Math.random()<.35)this.tone(out,t+.3,58,38,.4,'sine',.28,.004);if(Math.random()<.08)this.tone(out,t+.6,2093,2093,1.2,'sine',.03,.002)}}
    if(strings){const g=ac.createGain();g.gain.setValueAtTime(0,t0);g.gain.linearRampToValueAtTime(.16,t0+L*.6);g.gain.linearRampToValueAtTime(.05,t0+L);g.connect(out);const notes=[110,116.5,164.8,698.5,740];
     for(const f of notes){for(const dt of [-1.5,1.5]){const o=ac.createOscillator(),bp=ac.createBiquadFilter(),v=ac.createOscillator(),vg=ac.createGain();o.type='sawtooth';o.frequency.value=f;o.detune.value=dt*4;v.frequency.value=4.5+Math.random();vg.gain.value=f>500?9:4;v.connect(vg);vg.connect(o.detune);bp.type='bandpass';bp.frequency.value=f*2;bp.Q.value=1.2;o.connect(bp);bp.connect(g);o.start(t0);v.start(t0);o.stop(t0+L);v.stop(t0+L)}}}
    if(piano){const set=[220,233.1,329.6,349.2,493.9,523.3,311.1];for(let t=t0+3;t<t0+L-4;t+=2+Math.random()*4){const f=set[Math.random()*set.length|0];for(const [m,a] of [[1,.12],[2.01,.04],[3.02,.02]])this.tone(out,t,f*m,f*m,3.5,'sine',a,.003);if(Math.random()<.3)this.tone(out,t+.02,f*1.06,f*1.06,3,'triangle',.05,.003)}}
    return L},
   horror(t,on,env,ppos,dir){if(!HR)return;const out=env.outside,inside=!out,base=ppos.y<-1?'base':'up';
    if(on.mus&&!env.paused&&t>HR.nextMus){const L=this.music();HR.musEnd=t+L;HR.nextMus=t+L+240+Math.random()*120}
    musBus.gain.setTargetAtTime(on.mus?.9:0,t,.5);
    if(!on.amb)return;
    const rnd3=(r0,r1,yy)=>{const a=Math.random()*6.283,r=r0+Math.random()*(r1-r0);return [ppos.x+Math.cos(a)*r,yy==null?ppos.y+Math.random()*2:yy,ppos.z+Math.sin(a)*r]};
    if(t>HR.nextF&&base!=='base'){HR.nextF=t+(out?5+Math.random()*9:18+Math.random()*25);const [x,y,z]=rnd3(8,24,.5+Math.random()*4),d=this.at(x,y,z,inside),r=Math.random();
     if(r<.12)this.owl(d);else if(r<.55)this.twig(d,r<.2);else if(r<.85)this.rustle(d);else this.cry(d)}
    if(t>HR.nextB&&inside){HR.nextB=t+12+Math.random()*22;const [x,y,z]=rnd3(4,12),d=this.at(x,y,z,Math.random()<.4),r=Math.random();
     if(r<.25)this.groan(d);else if(r<.5)this.clicks(d);else if(r<.7)this.knock(d);else if(r<.85)this.motor(d);else this.creak()}
    if(t>HR.nextG&&inside&&base!=='base'&&!env.paused){HR.nextG=t+80+Math.random()*90;const sx=-dir.z,sz=dir.x,sd=Math.random()<.5?-1:1,d=this.at(ppos.x+sx*sd*2.5+dir.x*1.5,ppos.y+1.5,ppos.z+sz*sd*2.5+dir.z*1.5,false);const hard=Math.random()<.25;this.tap(d,hard);if(hard)setTimeout(()=>this.sting(),120)}}
 }})();

 // ---------------- movement, collision, levels ----------------
 const doorOpenState=Object.assign({},opt.doors||{});const power=Object.assign({},opt.power||{});const env={power:g=>g==='always'||!!power[g],flick:k=>flickOn(k),get outside(){return curMat==='grass'},get paused(){return paused}};
 let tt=0;const flickOn=k=>{if(!k)return true;const s=Math.sin(tt*(k===1?23:k===2?7:13))+Math.sin(tt*(k===1?3.1:k===2?1.3:5.7));return k===3?s>.6:s>-1.2};
 const onFloor=(x,z)=>{const out=[];for(const f of FLOORS){if(x<f.x0||x>f.x1||z<f.z0||z>f.z1)continue;if(f.door&&!doorOpenState[f.door])continue;out.push(f)}return out};
 function support(x,z,y){let best=null;for(const f of onFloor(x,z)){const h=floorY(f,x);if(h<=y+.36&&(!best||h>best.h))best={h,f}}if(!best)return null;for(const [a,b,c,d,y0,y1,st] of solids){if(st<.2||y1-y0>2.2||y1>best.h+2.0||y0<best.h-.2)continue;if(x>a&&x<b&&z>c&&z<d&&y1<=y+.36&&y1>best.h)best={h:y1,f:best.f,top:1}}return best}
 const RL=Object.values(ROOMS),HEAD=EYE+.14;
 const ceilAt=(x,z,y)=>{let c=1e9;for(const r of RL)if(x>r.x0&&x<r.x1&&z>r.z0&&z<r.z1&&y>=r.y-.6&&y<r.y+r.h)c=Math.min(c,r.y+r.h);return c};
 const blocked=(x,z,fy)=>{const r=.26;for(const [a,b,c,d,y0,y1,st] of solids)if(x>a-r&&x<b+r&&z>c-r&&z<d+r&&((fy<y1-st&&fy+1.7>y0)||(y1>fy-.05&&y1<fy+1.3&&y1+HEAD>ceilAt(x,z,y1-.01))))return true;return false};
 const near=(x,z)=>{const lo=py-(grounded?1.25:2.0);for(const f of onFloor(x,z)){const h=floorY(f,x);if(h<=py+.36&&h>=lo)return true}const s2=support(x,z,py+.36);return !!(s2&&s2.h>=lo)};
 const can=(x,z)=>{const r=.22;for(const [dx,dz] of [[r,0],[-r,0],[0,r],[0,-r]])if(!near(x+dx,z+dz))return null;const f=support(x,z,py);if(!f)return null;return blocked(x,z,py)?null:f};
 let curMat='tile',stepD=0,outside=false;

 // ---------------- controls ----------------
 const keys={};let locked=false,paused=false,target=null,last=performance.now(),exited=false;
 const ray=new T.Raycaster();ray.far=2.6;
 const KM={KeyW:'f',KeyZ:'f',ArrowUp:'f',KeyS:'b',ArrowDown:'b',KeyA:'l',KeyQ:'l',ArrowLeft:'l',KeyD:'r',ArrowRight:'r',ShiftLeft:'run',ShiftRight:'run'};
 const kd=e=>{if(paused)return;if(e.target.closest&&e.target.closest('input,textarea,select'))return;const k=KM[e.code];if(k){keys[k]=1;e.preventDefault()}else if(e.code==='Space'){e.preventDefault();if(grounded){vy=4.3;grounded=false;SND.step(curMat,.5)}}else if(e.code==='KeyE'||e.code==='Enter'){if(target){e.preventDefault();use()}}else if(e.code==='Tab'||e.code==='KeyN'){e.preventDefault();opt.onNotebook&&opt.onNotebook()}else if(e.code==='KeyI'){opt.onBag&&opt.onBag()}else if(e.code==='KeyP'||(e.code==='Escape'&&document.fullscreenElement)){e.preventDefault();opt.onMenu&&opt.onMenu()}else if(e.code==='KeyF'){head.visible=!head.visible;CUT.torch=head.visible;SND.blip(head.visible?1500:900,.04,'square',.05)}};
 const ku=e=>{const k=KM[e.code];if(k)keys[k]=0};addEventListener('keydown',kd);addEventListener('keyup',ku);
 const cv=R.domElement;
 const reqLock=()=>{SND.start();if(!coarse&&!paused)try{const p=cv.requestPointerLock();p&&p.catch&&p.catch(()=>{})}catch(e){}};
 cv.addEventListener('click',()=>{if(paused)return;SND.start();if(!locked&&!coarse)reqLock();else if(target)use()});
 const plc=()=>{locked=document.pointerLockElement===cv;if(locked&&paused){document.exitPointerLock();return}opt.onLockChange&&opt.onLockChange(locked)};document.addEventListener('pointerlockchange',plc);
 const mm=e=>{if(!locked||paused)return;const k=.0038*((opt.sens&&opt.sens())||1);yaw-=e.movementX*k;pitch=Math.max(-1.35,Math.min(1.35,pitch-e.movementY*k))};document.addEventListener('mousemove',mm);
 let tid=null,tx=0,ty=0,tmoved=0;
 cv.addEventListener('touchstart',e=>{SND.start();const t0=e.changedTouches[0];tid=t0.identifier;tx=t0.clientX;ty=t0.clientY;tmoved=0},{passive:true});
 cv.addEventListener('touchmove',e=>{for(const t0 of e.changedTouches)if(t0.identifier===tid){const dx=t0.clientX-tx,dy=t0.clientY-ty;tmoved+=Math.abs(dx)+Math.abs(dy);const k=.007*((opt.sens&&opt.sens())||1);yaw-=dx*k;pitch=Math.max(-1.3,Math.min(1.3,pitch-dy*k));tx=t0.clientX;ty=t0.clientY}},{passive:true});
 cv.addEventListener('touchend',e=>{for(const t0 of e.changedTouches)if(t0.identifier===tid){if(tmoved<8&&target)use();tid=null}});
 const use=()=>{if(!target||paused)return;SND.blip(660,.05,'square',.04);opt.onUse(target.id,target.kind)};

 const comp=new EffectComposer(R);comp.addPass(new RenderPass(S,cam));const bloom=new UnrealBloomPass(new T.Vector2(256,256),.4,.35,1.6);comp.addPass(bloom);
 const MB=new ShaderPass({uniforms:{tDiffuse:{value:null},dir:{value:new T.Vector2()}},vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
  fragmentShader:'uniform sampler2D tDiffuse;uniform vec2 dir;varying vec2 vUv;void main(){vec4 c=vec4(0.0);for(int i=0;i<8;i++){float t=(float(i)+0.5)/8.0-0.5;c+=texture2D(tDiffuse,vUv+dir*t);}gl_FragColor=c/8.0;}'});
 MB.enabled=false;comp.addPass(MB);comp.addPass(new OutputPass());let mbYaw=null,mbPitch=0;
 function resize(){const w=host.clientWidth||innerWidth,h=host.clientHeight||innerHeight;R.setSize(w,h,false);comp.setPixelRatio(R.getPixelRatio());comp.setSize(w,h);bloom.resolution.set(w/2,h/2);cam.aspect=w/h;cam.updateProjectionMatrix();}
 addEventListener('resize',resize);resize();
 let lastSig='',jy=0,vy=0,grounded=true,shTick=0,stam=1,restT=0,tired=false,stTick=0,pausedDrawn=false;
 const fwd=new T.Vector3(),rgt=new T.Vector3(),mv=new T.Vector3(),dir=new T.Vector3();let poolTick=0;

 function frame(now){raf=requestAnimationFrame(frame);const dt=Math.min(.05,(now-last)/1000);last=now;tt+=dt;if((liveT+=dt)>.07){liveT=0;for(const L of LIVE){plotDraw(L.g,128,80,L.bg,L.col,tt*L.sp,L.sd);L.t.needsUpdate=true}}
  if(!paused){const moving=keys.f||keys.b||keys.l||keys.r,running=keys.run&&moving&&stam>0;if(running){stam=Math.max(0,stam-dt/4.5);restT=0;if(stam===0)tired=true}else{restT+=dt;if(restT>.6)stam=Math.min(1,stam+dt/7)}if(tired&&stam>.35)tired=false;const sp=(running&&!tired?3.7:2.05)*dt;if(opt.onStamina&&(++stTick%4===0))opt.onStamina(stam,tired);fwd.set(-Math.sin(yaw),0,-Math.cos(yaw));rgt.set(-fwd.z,0,fwd.x);mv.set(0,0,0);if(keys.f)mv.add(fwd);if(keys.b)mv.sub(fwd);if(keys.r)mv.add(rgt);if(keys.l)mv.sub(rgt);
   if(mv.lengthSq()){mv.normalize().multiplyScalar(sp);let f=can(px+mv.x,pz+mv.z);if(f){px+=mv.x;pz+=mv.z}else{f=can(px+mv.x,pz);if(f)px+=mv.x;else{f=can(px,pz+mv.z);if(f)pz+=mv.z}}
    if(f){curMat=f.top?'metal':f.f.m;if(grounded)stepD+=sp;if(stepD>(keys.run&&stam>0?1.5:1.2)){stepD=0;SND.step(curMat)}if(f.f.outside&&!exited){exited=true;opt.onExit&&opt.onExit()}}}
   // vertical: gravity, landing, stepping down stairs
   const g=support(px,pz,py);const gh=g?g.h:py;
   if(!grounded||vy>0){vy-=11*dt;py+=vy*dt;{const cy=ceilAt(px,pz,py+.1);if(py+HEAD>cy){py=cy-HEAD;if(vy>0)vy=0}}if(py<=gh&&vy<=0){py=gh;vy=0;if(!grounded)SND.step(curMat,.8);grounded=true}}
   else if(py-gh>.4){grounded=false;vy=0}else py=gh}
  cam.position.set(px,py+EYE+(mv.lengthSq()&&!paused&&grounded?Math.sin(tt*6)*.02:0),pz);cam.rotation.set(pitch,yaw,0,'YXZ');
  ray.setFromCamera({x:0,y:0},cam);const hs=ray.intersectObjects(items.filter(i=>i.g.visible&&i.hit).map(i=>i.hit),false);const nt=hs.length?items.find(i=>i.hit===hs[0].object):null;
  if(nt!==target){target=nt;opt.onTarget&&opt.onTarget(nt?{id:nt.id,kind:nt.kind}:null)}
  // light pool: the nearest live lights get the real point lights
  if(tt>CUT.next){if((paused||!locked)&&!CUT.force)CUT.next=tt+20;else{CUT.next=tt+120+Math.random()*180;CUT.force=0;let rm=null;for(const r of Object.values(ROOMS))if(px>r.x0&&px<r.x1&&pz>r.z0&&pz<r.z1&&py>=r.y-.3&&py<r.y+r.h)rm=r;
   if(rm&&rm.name!=='Stairwell'){const d=1+Math.random()*2;CUT.lamps=LS.filter(l=>l.x>rm.x0&&l.x<rm.x1&&l.z>rm.z0&&l.z<rm.z1&&l.y>rm.y-.2&&l.y<rm.y+rm.h+.2&&env.power(l.grp));if(CUT.lamps.length){CUT.a=tt;CUT.b=tt+.5+d;SND.buzz();setTimeout(()=>SND.clunk(false),500);setTimeout(()=>SND.clunk(true),(d+.5)*1000);if(Math.random()<.35)setTimeout(()=>{const a=Math.random()*6.283;SND.knock(SND.at(px+Math.cos(a)*3,py+1.4,pz+Math.sin(a)*3,false))},900)}}}}
  if(CUT.lamps&&tt>CUT.b)CUT.lamps=null;
  {const cutNow=CUT.lamps&&tt>CUT.a+.5,out=curMat==='grass',mainOn=env.power('main'),want=(out?.14:(mainOn?.045:.025))*(cutNow?.3:1);hemi.intensity+=(want-hemi.intensity)*Math.min(1,dt*(cutNow?20:2));
   S.environmentIntensity+=((out?.01:(mainOn?.01:.004))*(cutNow?.3:1)-S.environmentIntensity)*Math.min(1,dt*2);moonL.intensity+=((out?.22:.02)-moonL.intensity)*Math.min(1,dt*2);
   if(CUT.torch===undefined)CUT.torch=head.visible;head.intensity=CUT.lamps?(tt<CUT.a+.9?(Math.random()<.5?7:1):0):7;}
  for(const l of LS){const on=env.power(l.grp);let goal=on&&(!l.flick||flickOn(l.flick))?1:0;if(CUT.lamps&&CUT.lamps.includes(l))goal=tt<CUT.a+.5?(Math.random()<.5?1:0):0;if(on&&l.t0!=null&&tt-l.t0<.8)l.v=Math.random()<.5?1:.1;else l.v+=(goal-l.v)*Math.min(1,dt*(l.flick||(CUT.lamps&&CUT.lamps.includes(l))?30:4));if(l.mesh)l.mesh.emissiveIntensity=l.v*(l.mesh===undefined?0:3)}
  if(++poolTick%6===1){const band=y=>y<-.2?0:y<5.2?1:y<7.17?2:3,pb=band(py+.3),fl=[-4,0,5.25,7.17][pb];
   const live=LS.filter(l=>l.v>.02&&band(l.y)===pb).map(l=>[l,(l.x-px)**2+(l.y-py-1.6)**2*2+(l.z-pz)**2]).sort((a,b)=>a[1]-b[1]);
   const ceil=live.filter(e=>e[0].y-fl>2.1&&e[0].int>=2.5).slice(0,SPOT.length),rest=live.filter(e=>!ceil.includes(e)).slice(0,POOL.length);
   SPOT.forEach((P,i)=>{const e=ceil[i],l=e?e[0]:null;if(P.userData.l!==l){P.userData.l=l;if(l){P.position.set(l.x,l.y-.05,l.z);P.target.position.set(l.x,l.y-5,l.z);P.target.updateMatrixWorld();P.color.copy(l.col);P.distance=l.dist*1.15;P.shadow.needsUpdate=true;R.shadowMap.needsUpdate=true}}});
   POOL.forEach((P,i)=>{const e=rest[i];P.userData.l=e?e[0]:null;if(e){P.position.set(e[0].x,e[0].y,e[0].z);P.color.copy(e[0].col);P.distance=e[0].dist}})}
  POOL.forEach(P=>{const l=P.userData.l;P.intensity=l?l.v*l.int:0});SPOT.forEach(P=>{const l=P.userData.l;P.intensity=l?l.v*l.int*1.6:0});
  for(const [m,grp] of screens){const on=env.power(grp);m.material.emissiveIntensity+=((on?1.1:.04)-m.material.emissiveIntensity)*dt*3}
  
  for(const it of items){if(it.kind==='note'&&!it.read&&it.glow){const s=Math.sin(tt*2.4+it.g.position.x);it.glow.intensity=.5+s*.2;it.mesh.material.emissiveIntensity=.32+s*.13}if(it.kind==='item'&&it.g.visible){it.g.rotation.y+=dt*.8;it.glow.intensity=.4+Math.sin(tt*3)*.15}}
  for(const d of Object.values(doorObj)){const goal=doorOpenState[d.g.userData.id]?1:0;d.v+=(goal-d.v)*Math.min(1,dt*2.2);const off=d.v*d.d.w*.48;if(d.d.axis==='x'){d.L.position.x=-d.d.w/4-off;d.Rr.position.x=d.d.w/4+off}else{d.L.position.z=-d.d.w/4-off;d.Rr.position.z=d.d.w/4+off}}
  liquid.position.y=1.17+Math.sin(tt*1.5)*.01;dust.rotation.y=Math.sin(tt*.05)*.03;dust.position.y=Math.sin(tt*.2)*.05;exitSign.material.emissiveIntensity=doorOpenState.d_exit?.9+Math.sin(tt*4)*.5:.9;
  for(let i=0;i<FN;i++){const [a,s,b]=fph[i],v=Math.max(0,Math.sin(tt*s*2+a))**3;fc[i*3]=v*.9;fc[i*3+1]=v;fc[i*3+2]=v*.35;fp[i*3]+=Math.sin(tt*.4+b)*.002;fp[i*3+1]+=Math.cos(tt*.5+a)*.0015}fg.attributes.color.needsUpdate=true;fg.attributes.position.needsUpdate=true;
  cam.getWorldDirection(dir);SND.frame(dt,cam.position,dir,env);
  const sig=px.toFixed(2)+pz.toFixed(2)+py.toFixed(2)+yaw.toFixed(3)+pitch.toFixed(3)+vy.toFixed(1);if(sig!==lastSig||tt<1){lastSig=sig;if((++shTick&1)||tt<1)R.shadowMap.needsUpdate=true}
  if(paused){if(pausedDrawn)return;pausedDrawn=true}else pausedDrawn=false;
  WIND.value=tt;for(const m of MIST){const s=m.sp;s.position.x=m.x+Math.sin(tt*.04+m.ph)*3;s.position.z=m.z+Math.cos(tt*.03+m.ph)*2;const d=Math.hypot(s.position.x-px,s.position.z-pz);s.material.opacity=m.op*(.65+.35*Math.sin(tt*.12+m.ph))*Math.min(1,Math.max(0,(d-2.5)/6))}
  {DR.acc+=dt;DR.n++;if(DR.n>=60){const avg=DR.acc/DR.n;DR.acc=0;DR.n=0;const base=Math.min(devicePixelRatio,coarse?1.1:1.25);let pr=R.getPixelRatio();if(avg>1/28&&pr>.6)pr=Math.max(.6,pr-.1);else if(avg<1/50&&pr<base)pr=Math.min(base,pr+.05);if(pr!==R.getPixelRatio()){R.setPixelRatio(pr);resize()}}}
  {if(mbYaw===null){mbYaw=yaw;mbPitch=pitch}let dy=yaw-mbYaw;dy=Math.atan2(Math.sin(dy),Math.cos(dy));const dp=pitch-mbPitch;mbYaw=yaw;mbPitch=pitch;
   const fv=cam.fov*Math.PI/180,fh=2*Math.atan(Math.tan(fv/2)*cam.aspect);let bx=-dy/fh*.55,by=dp/fv*.55;const L=Math.hypot(bx,by);if(L>.05){bx*=.05/L;by*=.05/L}
   const on=(opt.gfx?opt.gfx().blur!==false:true)&&L>.002&&Math.abs(dy)<.4;MB.enabled=on;if(on)MB.uniforms.dir.value.set(bx,by)}
  if(!opt.noRender||tt<.3){if(opt.gfx&&opt.gfx().bloom!==false)comp.render();else R.render(S,cam)}}
 for(const [id,d] of Object.entries(doorObj))d.g.userData.id=id;
 // ---- automatic hitboxes: objects >= ~20 cm sitting on a bench or table top block you when you stand up there ----
 {S.updateMatrixWorld(true);const bb=new T.Box3(),tops=solids.slice();let n=0;
  for(const o of S.children){if(o.userData.noHit||o.userData.dyn||o.isLight||o.isPoints||!(o.isMesh||o.isGroup))continue;if(o.isMesh&&(o.material===AOM||o.material===AOW||o.material===LEAF||o.material===LEAF2))continue;
   bb.setFromObject(o);if(bb.isEmpty())continue;const dx=bb.max.x-bb.min.x,dy=bb.max.y-bb.min.y,dz=bb.max.z-bb.min.z;if(Math.max(dx,dy,dz)<.2||dy<.06||dy>1.3||dx>2.5||dz>2.5)continue;
   const cx=(bb.min.x+bb.max.x)/2,cz=(bb.min.z+bb.max.z)/2;const on=tops.some(([a,b,c,d,y0,y1])=>cx>a&&cx<b&&cz>c&&cz<d&&Math.abs(y1-bb.min.y)<.09&&y1-y0>.5);
   if(on){solid(bb.min.x,bb.max.x,bb.min.z,bb.max.z,bb.min.y,bb.max.y,.05);n++}}
  S.userData.autoHits=n}
 // ---- level culling: each merged batch belongs to one storey; storeys you cannot see are not drawn ----
 const CELLS=[];let shownLv=null;
 function roomLevel(x,y,z,forMesh){let best=null;for(const [id,r] of Object.entries(ROOMS)){if(x<r.x0-.02||x>r.x1+.02||z<r.z0-.02||z>r.z1+.02)continue;if(y<r.y-.3||y>r.y+r.h+.05)continue;if(id==='stair')return 'a';if(!best||r.y>best.y)best=r}return best?String(best.y):(forMesh?'a':'out')}
 function cullLevels(){const lv=roomLevel(px,py+.1,pz,false);if(lv===shownLv)return;shownLv=lv;for(const c of CELLS)c.mm.visible=lv==='a'?true:lv==='out'?c.lv!=='-4':c.lv===lv}
 for(const l of LS){const bx=[9.2,16.2],by=[-4,10.4],bz=[-7,-3];if(l.x>bx[0]&&l.x<bx[1]&&l.z>bz[0]&&l.z<bz[1])continue;const dx=Math.max(bx[0]-l.x,0,l.x-bx[1]),dy=Math.max(by[0]-l.y,0,l.y-by[1]),dz=Math.max(bz[0]-l.z,0,l.z-bz[1]),d=Math.hypot(dx,dy,dz);if(d<l.dist)l.dist=Math.max(.6,d-.05)}
 // ---- merge every static mesh that shares a material: hundreds of draw calls become a few dozen ----
 liquid.userData.dyn=1;exitSign.userData.dyn=1;
 S.traverse(m=>{if(!m.isMesh||!m.material||!m.material.userData||!m.material.userData.atlas||m.userData.uvDone)return;const uv=m.geometry.attributes.uv;if(!uv||uv.count!==4)return;const c=(rnd()*9)|0,cu=c%3,cv=2-((c/3)|0);for(let i=0;i<4;i++)uv.setXY(i,(cu+.04+uv.getX(i)*.92)/3,(cv+.04+uv.getY(i)*.92)/3);m.userData.uvDone=1});
 {const groups=new Map();const kill=[];S.updateMatrixWorld(true);
  for(const m of S.children){if(!m.isMesh||m.userData.dyn||!m.geometry||m.geometry.type==='SphereGeometry')continue;const mat=m.material;if(Array.isArray(mat)||!Object.values(mc).includes(mat))continue;
   const g=m.geometry.index?m.geometry.clone():m.geometry.clone();g.applyMatrix4(m.matrixWorld);for(const k of Object.keys(g.attributes))if(!['position','normal','uv'].includes(k))g.deleteAttribute(k);if(!g.attributes.uv||!g.attributes.normal)continue;
   if((mat.map||mat.normalMap)&&!mat.userData.atlas){const P=g.attributes.position,N=g.attributes.normal,UV=g.attributes.uv,U=1.6;for(let i=0;i<P.count;i++){const ax=Math.abs(N.getX(i)),ay=Math.abs(N.getY(i)),az=Math.abs(N.getZ(i));if(ax>=ay&&ax>=az)UV.setXY(i,P.getZ(i)/U,P.getY(i)/U);else if(ay>=az)UV.setXY(i,P.getX(i)/U,P.getZ(i)/U);else UV.setXY(i,P.getX(i)/U,P.getY(i)/U)}}
   g.computeBoundingBox();const bc=new T.Vector3();g.boundingBox.getCenter(bc);const lv=roomLevel(bc.x,bc.y,bc.z,true);const key=mat.uuid+'|'+lv+'|'+(lv==='a'?'':Math.floor(bc.x/12)+':'+Math.floor(bc.z/12));
   if(!groups.has(key))groups.set(key,{mat,lv,gs:[]});groups.get(key).gs.push(g);kill.push(m)}
  for(const m of kill){S.remove(m);m.geometry.dispose()}
  for(const {mat,lv,gs} of groups.values()){const idx=gs.filter(g=>g.index),non=gs.filter(g=>!g.index);for(const set of [idx,non]){if(!set.length)continue;const mg=mergeGeometries(set,false);if(!mg)continue;const mm=new T.Mesh(mg,mat);mm.castShadow=!mat.transparent&&!mat.userData.noShadow;mm.receiveShadow=true;S.add(mm);if(lv!=='a')CELLS.push({mm,lv})}}}
 try{R.compile(S,cam)}catch(e){}
 const DR={acc:0,n:0},CUT={next:120+Math.random()*120,lamps:null,a:0,b:0};if(globalThis.__S)globalThis.__HZ={cut:()=>{CUT.next=0;CUT.force=1},snd:SND,ls:LS,c:CUT};let liveT=0,raf=requestAnimationFrame(frame);

 return {
  setPower(g,on,instant){const was=!!power[g];power[g]=!!on;if(on&&!was&&!instant){for(const l of LS)if(l.grp===g)l.t0=tt;SND.power()}if(instant)for(const l of LS)if(l.grp===g)l.v=on?1:0},
  setDoor(id,open,instant){doorOpenState[id]=!!open;if(instant&&doorObj[id])doorObj[id].v=open?1:0;else if(open)SND.door()},
  setObj(id,st){const it=items.find(i=>i.id===id);if(!it)return;if('hidden' in st)it.g.visible=!st.hidden;if(st.read&&it.kind==='note'){it.read=true;it.mesh.material=paperRead;it.glow.intensity=0}if('done' in st&&it.led){it.done=st.done;it.led.material.emissive.set(st.done?'#4f9':'#f44');it.glow.color.set(st.done?'#5f9':'#f66')}if('active' in st&&it.kind==='station'&&it.glow)it.glow.intensity=st.active?.8:0;target=null},
  event(type,arg,instant){if(type==='grow'&&GROW[arg]){GROW[arg].visible=true;if(arg==='F'&&fzClosed)fzClosed.visible=false;if(!instant)SND.power()}else if(type==='flicker'){for(const l of LS)if(env.power(l.grp))l.t0=tt}else if(type==='slam')SND.slam();else if(type==='creak')SND.creak()},
  pause(p){paused=!!p;for(const k in keys)keys[k]=0;if(paused&&document.pointerLockElement)document.exitPointerLock()},
  resume(){paused=false;reqLock()},
  setKey(k,v){keys[k]=v?1:0},look(dx,dy){yaw-=dx;pitch=Math.max(-1.3,Math.min(1.3,pitch-dy))},
  pos(){return {x:px,y:py,z:pz,yaw}},place(x,z,y,yw){px=x;pz=z;if(y!=null)py=y;if(yw!=null)yaw=yw},
  sfx:SND,stats(){return {calls:R.info.render.calls,tris:R.info.render.triangles,hits:S.userData.autoHits,solids:solids.length}},
  dispose(){cancelAnimationFrame(raf);removeEventListener('keydown',kd);removeEventListener('keyup',ku);removeEventListener('resize',resize);document.removeEventListener('pointerlockchange',plc);document.removeEventListener('mousemove',mm);if(document.pointerLockElement)document.exitPointerLock();SND.close();R.dispose();cv.remove()}
 };
}
