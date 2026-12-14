import {candidatesFromOfficialSites} from "./prospect-agent-model.ts";
// Public company websites independently found on their own contact pages on
// 2026-12-14. These are candidates only, not verified leads; every domain
// must pass the official site, robots, mailbox, audit and CRM/history gates.
const sources=[
 {name:"Duran Decor",site:"https://durandecor.com.br/",discovery:"https://durandecor.com.br/contato/"},
 {name:"Ville Dekor",site:"https://villedekor.com.br/",discovery:"https://villedekor.com.br/"},
 {name:"Jeh Modas",site:"https://jehmodaseacessorios.com.br/",discovery:"https://jehmodaseacessorios.com.br/"},
 {name:"Remix",site:"https://www.remixbrecho.com.br/",discovery:"https://www.remixbrecho.com.br/shop/"},
 {name:"Ulip",site:"https://www.ulipacessorios.com.br/",discovery:"https://www.ulipacessorios.com.br/pages/sobre-nos"},
 {name:"Lignina",site:"https://ligninamoveisplanejados.com.br/",discovery:"https://ligninamoveisplanejados.com.br/projetos/"},
 {name:"Criare",site:"https://criarefloripa.com.br/",discovery:"https://criarefloripa.com.br/"},
 {name:"Canto Decoratto",site:"https://cantodecoratto.com.br/",discovery:"https://cantodecoratto.com.br/sobre/"},
 {name:"Sofistique",site:"https://sofistique.com.br/",discovery:"https://sofistique.com.br/empresa/"},
 {name:"Armanda",site:"https://armandamoveis.com.br/",discovery:"https://armandamoveis.com.br/"},
 {name:"Allvena",site:"https://www.allvena.com.br/",discovery:"https://www.allvena.com.br/"}
];
export const publicSeed=candidatesFromOfficialSites(JSON.stringify(sources));
