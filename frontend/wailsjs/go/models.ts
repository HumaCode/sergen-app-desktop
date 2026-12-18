export namespace importer {
	
	export class Sheet {
	    headers: string[];
	    rows: string[][];
	
	    static createFrom(source: any = {}) {
	        return new Sheet(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.headers = source["headers"];
	        this.rows = source["rows"];
	    }
	}

}

export namespace main {
	
	export class BackupInfo {
	    app: string;
	    version: number;
	    createdAt: string;
	    dataDir: string;
	    computer: string;
	    events: number;
	    participants: number;
	    templates: number;
	    auto: boolean;
	    path: string;
	    size: number;
	    names: string[];
	
	    static createFrom(source: any = {}) {
	        return new BackupInfo(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.app = source["app"];
	        this.version = source["version"];
	        this.createdAt = source["createdAt"];
	        this.dataDir = source["dataDir"];
	        this.computer = source["computer"];
	        this.events = source["events"];
	        this.participants = source["participants"];
	        this.templates = source["templates"];
	        this.auto = source["auto"];
	        this.path = source["path"];
	        this.size = source["size"];
	        this.names = source["names"];
	    }
	}
	export class DuplicateOptions {
	    sourceId: number;
	    name: string;
	    code: string;
	    date: string;
	    location: string;
	    templates: boolean;
	    email: boolean;
	    participants: boolean;
	
	    static createFrom(source: any = {}) {
	        return new DuplicateOptions(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.sourceId = source["sourceId"];
	        this.name = source["name"];
	        this.code = source["code"];
	        this.date = source["date"];
	        this.location = source["location"];
	        this.templates = source["templates"];
	        this.email = source["email"];
	        this.participants = source["participants"];
	    }
	}
	export class DuplicateResult {
	    event: store.Event;
	    categories: number;
	    templates: number;
	    participants: number;
	
	    static createFrom(source: any = {}) {
	        return new DuplicateResult(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.event = this.convertValues(source["event"], store.Event);
	        this.categories = source["categories"];
	        this.templates = source["templates"];
	        this.participants = source["participants"];
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class EmailPreview {
	    to: string;
	    subject: string;
	    body: string;
	    attachment: string;
	    html: string;
	
	    static createFrom(source: any = {}) {
	        return new EmailPreview(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.to = source["to"];
	        this.subject = source["subject"];
	        this.body = source["body"];
	        this.attachment = source["attachment"];
	        this.html = source["html"];
	    }
	}
	export class EmailTemplate {
	    subject: string;
	    body: string;
	
	    static createFrom(source: any = {}) {
	        return new EmailTemplate(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.subject = source["subject"];
	        this.body = source["body"];
	    }
	}
	export class EventStats {
	    participants: number;
	    categories: number;
	    templates: number;
	    numbered: number;
	    emailed: number;
	
	    static createFrom(source: any = {}) {
	        return new EventStats(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.participants = source["participants"];
	        this.categories = source["categories"];
	        this.templates = source["templates"];
	        this.numbered = source["numbered"];
	        this.emailed = source["emailed"];
	    }
	}
	export class FontInfo {
	    name: string;
	    path: string;
	    file: string;
	
	    static createFrom(source: any = {}) {
	        return new FontInfo(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.name = source["name"];
	        this.path = source["path"];
	        this.file = source["file"];
	    }
	}
	export class GenerateOneOptions {
	    participantId: number;
	    png: boolean;
	    pdf: boolean;
	    replaceLast: boolean;
	    outputDir: string;
	
	    static createFrom(source: any = {}) {
	        return new GenerateOneOptions(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.participantId = source["participantId"];
	        this.png = source["png"];
	        this.pdf = source["pdf"];
	        this.replaceLast = source["replaceLast"];
	        this.outputDir = source["outputDir"];
	    }
	}
	export class GenerateOneResult {
	    dir: string;
	    files: string[];
	    removed: string[];
	    number: string;
	
	    static createFrom(source: any = {}) {
	        return new GenerateOneResult(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.dir = source["dir"];
	        this.files = source["files"];
	        this.removed = source["removed"];
	        this.number = source["number"];
	    }
	}
	export class GenerateOptions {
	    eventId: number;
	    categoryIds: number[];
	    png: boolean;
	    pdf: boolean;
	    mergedPdf: boolean;
	    zip: boolean;
	    outputDir: string;
	
	    static createFrom(source: any = {}) {
	        return new GenerateOptions(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.eventId = source["eventId"];
	        this.categoryIds = source["categoryIds"];
	        this.png = source["png"];
	        this.pdf = source["pdf"];
	        this.mergedPdf = source["mergedPdf"];
	        this.zip = source["zip"];
	        this.outputDir = source["outputDir"];
	    }
	}
	export class GenerateResult {
	    outputDir: string;
	    count: number;
	    errors: string[];
	    seconds: number;
	
	    static createFrom(source: any = {}) {
	        return new GenerateResult(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.outputDir = source["outputDir"];
	        this.count = source["count"];
	        this.errors = source["errors"];
	        this.seconds = source["seconds"];
	    }
	}
	export class ImportMapping {
	    path: string;
	    eventId: number;
	    nameCol: number;
	    emailCol: number;
	    categoryCol: number;
	    numberCol: number;
	    defaultCategoryId: number;
	    skipDuplicates: boolean;
	
	    static createFrom(source: any = {}) {
	        return new ImportMapping(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.path = source["path"];
	        this.eventId = source["eventId"];
	        this.nameCol = source["nameCol"];
	        this.emailCol = source["emailCol"];
	        this.categoryCol = source["categoryCol"];
	        this.numberCol = source["numberCol"];
	        this.defaultCategoryId = source["defaultCategoryId"];
	        this.skipDuplicates = source["skipDuplicates"];
	    }
	}
	export class ImportResult {
	    imported: number;
	    skipped: number;
	    duplicates: string[];
	
	    static createFrom(source: any = {}) {
	        return new ImportResult(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.imported = source["imported"];
	        this.skipped = source["skipped"];
	        this.duplicates = source["duplicates"];
	    }
	}
	export class RestoreResult {
	    safetyBackup: string;
	    smtpReset: boolean;
	
	    static createFrom(source: any = {}) {
	        return new RestoreResult(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.safetyBackup = source["safetyBackup"];
	        this.smtpReset = source["smtpReset"];
	    }
	}
	export class SMTPSettings {
	    host: string;
	    port: number;
	    security: string;
	    username: string;
	    password: string;
	    hasPassword: boolean;
	    fromName: string;
	    fromAddr: string;
	    delayMs: number;
	
	    static createFrom(source: any = {}) {
	        return new SMTPSettings(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.host = source["host"];
	        this.port = source["port"];
	        this.security = source["security"];
	        this.username = source["username"];
	        this.password = source["password"];
	        this.hasPassword = source["hasPassword"];
	        this.fromName = source["fromName"];
	        this.fromAddr = source["fromAddr"];
	        this.delayMs = source["delayMs"];
	    }
	}
	export class SendEmailOptions {
	    eventId: number;
	    categoryIds: number[];
	    participantIds: number[];
	    skipSent: boolean;
	    onlyFailed: boolean;
	
	    static createFrom(source: any = {}) {
	        return new SendEmailOptions(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.eventId = source["eventId"];
	        this.categoryIds = source["categoryIds"];
	        this.participantIds = source["participantIds"];
	        this.skipSent = source["skipSent"];
	        this.onlyFailed = source["onlyFailed"];
	    }
	}
	export class SendEmailResult {
	    sent: number;
	    failed: number;
	    skipped: number;
	    cancelled: boolean;
	
	    static createFrom(source: any = {}) {
	        return new SendEmailResult(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.sent = source["sent"];
	        this.failed = source["failed"];
	        this.skipped = source["skipped"];
	        this.cancelled = source["cancelled"];
	    }
	}
	export class VerifyResult {
	    found: boolean;
	    participant: store.Participant;
	    event: store.Event;
	    image: string;
	    suggestions: store.Suggestion[];
	
	    static createFrom(source: any = {}) {
	        return new VerifyResult(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.found = source["found"];
	        this.participant = this.convertValues(source["participant"], store.Participant);
	        this.event = this.convertValues(source["event"], store.Event);
	        this.image = source["image"];
	        this.suggestions = this.convertValues(source["suggestions"], store.Suggestion);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}
	export class VerifySettings {
	    baseUrl: string;
	    title: string;
	    org: string;
	    exportDir: string;
	    exported: string;
	    count: number;
	    pending: number;
	
	    static createFrom(source: any = {}) {
	        return new VerifySettings(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.baseUrl = source["baseUrl"];
	        this.title = source["title"];
	        this.org = source["org"];
	        this.exportDir = source["exportDir"];
	        this.exported = source["exported"];
	        this.count = source["count"];
	        this.pending = source["pending"];
	    }
	}

}

export namespace store {
	
	export class Category {
	    id: number;
	    eventId: number;
	    name: string;
	    count: number;
	
	    static createFrom(source: any = {}) {
	        return new Category(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.eventId = source["eventId"];
	        this.name = source["name"];
	        this.count = source["count"];
	    }
	}
	export class Event {
	    id: number;
	    name: string;
	    code: string;
	    date: string;
	    location: string;
	    numberFormat: string;
	    nextSeq: number;
	
	    static createFrom(source: any = {}) {
	        return new Event(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.name = source["name"];
	        this.code = source["code"];
	        this.date = source["date"];
	        this.location = source["location"];
	        this.numberFormat = source["numberFormat"];
	        this.nextSeq = source["nextSeq"];
	    }
	}
	export class Field {
	    id: string;
	    text: string;
	    x: number;
	    y: number;
	    fontSize: number;
	    font: string;
	    color: string;
	    align: string;
	    maxWidth: number;
	    type: string;
	    bg: string;
	
	    static createFrom(source: any = {}) {
	        return new Field(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.text = source["text"];
	        this.x = source["x"];
	        this.y = source["y"];
	        this.fontSize = source["fontSize"];
	        this.font = source["font"];
	        this.color = source["color"];
	        this.align = source["align"];
	        this.maxWidth = source["maxWidth"];
	        this.type = source["type"];
	        this.bg = source["bg"];
	    }
	}
	export class Participant {
	    id: number;
	    eventId: number;
	    categoryId: number;
	    categoryName: string;
	    name: string;
	    email: string;
	    number: string;
	    verifyCode: string;
	    emailStatus: string;
	    emailSentAt: string;
	    emailError: string;
	    extra: Record<string, string>;
	
	    static createFrom(source: any = {}) {
	        return new Participant(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.eventId = source["eventId"];
	        this.categoryId = source["categoryId"];
	        this.categoryName = source["categoryName"];
	        this.name = source["name"];
	        this.email = source["email"];
	        this.number = source["number"];
	        this.verifyCode = source["verifyCode"];
	        this.emailStatus = source["emailStatus"];
	        this.emailSentAt = source["emailSentAt"];
	        this.emailError = source["emailError"];
	        this.extra = source["extra"];
	    }
	}
	export class Suggestion {
	    participantId: number;
	    number: string;
	    verifyCode: string;
	    name: string;
	    eventName: string;
	
	    static createFrom(source: any = {}) {
	        return new Suggestion(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.participantId = source["participantId"];
	        this.number = source["number"];
	        this.verifyCode = source["verifyCode"];
	        this.name = source["name"];
	        this.eventName = source["eventName"];
	    }
	}
	export class Template {
	    id: number;
	    eventId: number;
	    categoryId: number;
	    name: string;
	    imagePath: string;
	    width: number;
	    height: number;
	    fields: Field[];
	
	    static createFrom(source: any = {}) {
	        return new Template(source);
	    }
	
	    constructor(source: any = {}) {
	        if ('string' === typeof source) source = JSON.parse(source);
	        this.id = source["id"];
	        this.eventId = source["eventId"];
	        this.categoryId = source["categoryId"];
	        this.name = source["name"];
	        this.imagePath = source["imagePath"];
	        this.width = source["width"];
	        this.height = source["height"];
	        this.fields = this.convertValues(source["fields"], Field);
	    }
	
		convertValues(a: any, classs: any, asMap: boolean = false): any {
		    if (!a) {
		        return a;
		    }
		    if (a.slice && a.map) {
		        return (a as any[]).map(elem => this.convertValues(elem, classs));
		    } else if ("object" === typeof a) {
		        if (asMap) {
		            for (const key of Object.keys(a)) {
		                a[key] = new classs(a[key]);
		            }
		            return a;
		        }
		        return new classs(a);
		    }
		    return a;
		}
	}

}

