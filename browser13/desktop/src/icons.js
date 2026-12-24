import {Star,UserRound,Pin,MemoryStick,Puzzle,PanelsTopLeft,Moon,Pencil,createElement,Globe,Library,CodeXml,SquareTerminal,Settings2,Plus,ArrowLeft,ArrowRight,ArrowUp,RotateCw,Search,Bookmark,ExternalLink,Sparkles,PanelRight,X,Trash2,FolderOpen,Save,MessageCirclePlus,Text,Mic,FileText,Link2,LockKeyhole,TriangleAlert,LoaderCircle} from 'lucide';
const icons={star:Star,user:UserRound,pin:Pin,memory:MemoryStick,addons:Puzzle,spaces:PanelsTopLeft,moon:Moon,edit:Pencil,globe:Globe,library:Library,code:CodeXml,terminal:SquareTerminal,settings:Settings2,plus:Plus,back:ArrowLeft,forward:ArrowRight,arrow:ArrowRight,up:ArrowUp,reload:RotateCw,search:Search,bookmark:Bookmark,external:ExternalLink,spark:Sparkles,panel:PanelRight,x:X,trash:Trash2,folder:FolderOpen,save:Save,clear:MessageCirclePlus,text:Text,mic:Mic,file:FileText,link:Link2,lock:LockKeyhole,warn:TriangleAlert,load:LoaderCircle};
export const icon=name=>createElement(icons[name]);
export const logos={
  youtube:'<rect x="0" y="5" rx="6" width="32" height="22" fill="#f03"/><path d="M13 10.5v11L23 16Z" fill="white"/>',
  telegram:'<circle fill="#27a8e9" cx="16" cy="16" r="16"/><path fill="#fff" d="M6 15.3 24 8.4Q26 7.7 25.3 10L22.5 24Q22 25.5 20 24L14 19.5Q13 19 14 18L21 11.8 11.3 17.8 6 16.6Q4 16 6 15.3Z"/>',
  photos:'<path fill="#fbbc04" d="M0 16a8 8 0 0 1 16 0Z"/><path fill="#ea4335" d="M16 0a8 8 0 0 1 0 16Z"/><path fill="#4285f4" d="M16 16h16a8 8 0 0 1-16 0Z"/><path fill="#34a853" d="M16 32a8 8 0 0 1 0-16Z"/>',
  github:'<circle cx="16" cy="16" r="16" fill="#20272c"/><path fill="#fff" d="M12 30v-3q-6 1-7-4c-.6-1-2-1-2-2 3-1 4 2 5 2.5q2 1 4 .2l1-2C6 21 5 17 5 14c0-2 1-4 2-5q-.7-2.5 0-5 2 0 5 2a16 16 0 0 1 8 0q3-2 5-2 .8 3 0 5 2 2 2 5 0 7-8 8c1 1 1 2 1 3v6h-8Z"/>'
};
