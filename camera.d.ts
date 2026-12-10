/**
 * `@nordikode/components/camera` (SIGN-2195): ONE camera and ONE photo editor
 * for every place a photo is taken — «like Snapchat», and the same
 * everywhere. They moved here from Sign's customer intake (the full-screen
 * camera of SIGN-1892/SIGN-1893, the editor of SIGN-1959).
 *
 * `NkPhotoCapture` is the finished camera with the editor: the app opens it
 * and gets the files when the person is done. `NkCamera` and `NkPhotoEditor`
 * are the parts, for an app that runs the camera itself (Sign's intake).
 *
 * This file is maintained by hand, like `index.d.ts` and the other entries'
 * declaration files: the build does not write it. It is checked, though —
 * `npm run type-check` fails when the values declared here are not the ones
 * `src/camera` exports (`src/camera/declarations.check.ts`). A type changed in
 * the source is changed here in the same pull request.
 */

/* ---------- The phone's check (src/camera/photoQuality.ts) ---------- */

export type PhotoQualityVerdict = 'ok' | 'blurry' | 'dark' | 'bright';
export interface PhotoQuality {
    verdict: PhotoQualityVerdict;
    /** Variansen i Laplace-filteret; lav = uskarpt. */
    sharpness: number;
    /** Snittlysheten, 0–255. */
    brightness: number;
}
export declare const PHOTO_QUALITY_THRESHOLDS: {
    readonly minSharpness: 60;
    readonly minBrightness: 45;
    readonly maxBrightness: 238;
};
export declare const analyzePhotoFile: (file: Blob) => Promise<PhotoQuality | null>;
export declare const needsDeviceRetake: (quality: PhotoQuality | null | undefined) => boolean;

/* ---------- The camera in the page (src/camera/cameraStream.ts) ---------- */

export type CameraFacing = 'environment' | 'user';
export type CameraUnavailableReason = 'unsupported' | 'denied' | 'unavailable';
export interface CameraOpenResult {
    stream: MediaStream | null;
    reason: CameraUnavailableReason | null;
    /** Demoens tegnede bilde i stedet for et ekte kamera. */
    simulated: boolean;
}
export interface CapturedPhoto {
    file: File;
    quality: PhotoQuality | null;
    width: number;
    height: number;
}
export declare const openCameraStream: (facing?: CameraFacing) => Promise<CameraOpenResult>;
export declare const stopCameraStream: (stream: MediaStream | null | undefined) => void;
export declare const hasSeveralCameras: () => Promise<boolean>;
export declare const captureVideoFrame: (video: HTMLVideoElement, name: string) => Promise<CapturedPhoto | null>;
export interface SimulatedCamera {
    stream: MediaStream;
    stop: () => void;
}
export declare const createSimulatedCamera: () => SimulatedCamera | null;

/* ---------- Recording (src/camera/videoRecorder.ts, src/camera/videoStills.ts) ---------- */

export declare const VIDEO_MAX_SECONDS = 45;
export declare const openRecordingMicrophone: () => Promise<MediaStreamTrack | null>;
export declare const formatRecordingTime: (milliseconds: number) => string;
export declare const isVideoStillName: (fileName: unknown) => boolean;
export interface VideoStill {
    file: File;
    quality: PhotoQuality;
    timeMs: number;
}

/* ---------- The shapes (src/camera/types.ts) ---------- */

/** A label the user can put on the photo: the text as it should stand, and its colour (ink on the photo, not theme). */
export type PhotoEditorLabel = {
    text: string;
    color: string;
};
/** The tool the editor opens with, when it is opened from a choice such as «Arrow» by the photo in the camera. */
export type PhotoEditorInitialTool = 'pen' | 'arrow' | 'text' | 'blur';
export type PhotoEditorResult = {
    /** The photo to use: a new JPEG when something was changed, else the original. */
    file: File | Blob;
    /** The original, untouched. It is never overwritten. */
    original: File | Blob;
    /** `true` when the user drew, wrote, blurred or cropped. */
    edited: boolean;
};
/**
 * The mark on a photo in the camera's row: a ring while it is being checked
 * (`checking`, `uploading` for a video), a tick when it is received
 * (`ok`, `uploaded`) or looks good on the phone (`good`), an arrow when it
 * should be retaken (`retake`), nothing for `neutral`.
 */
export type CameraShotStatus = 'checking' | 'ok' | 'good' | 'retake' | 'neutral' | 'uploading' | 'uploaded';
export type CameraCaptureMode = 'photo' | 'video';
/** The tools by the last photo: they open the editor right in the tool. */
export type CameraEditTool = PhotoEditorInitialTool;
export interface CameraShot {
    id: string;
    /** A local preview; `null` for files the browser cannot show. */
    previewUrl: string | null;
    kind: 'photo' | 'document' | 'video';
    status: CameraShotStatus;
    /** The photo can be drawn on: the file is on the phone and can be shown. */
    editable?: boolean;
}
export interface CameraVideo {
    file: File;
    durationMs: number;
    hasAudio: boolean;
    /** The stills picked from the recording, in the order they were filmed. */
    stills: VideoStill[];
    /** `performance.now()` when the recording was stopped — the start of the measurement. */
    stoppedAt: number;
}
export interface CameraCapture {
    file: File;
    /** The phone's own check; `null` when the photo could not be measured. */
    quality: PhotoQuality | null;
    /** `performance.now()` when the user pressed — the start of the measurement. */
    capturedAt: number;
    /** When the phone's check was done. */
    checkedAt: number;
    source: 'camera' | 'native';
}
export interface CameraAvailability {
    available: boolean;
    reason: CameraUnavailableReason | null;
    simulated: boolean;
}
/**
 * One of the files `NkPhotoCapture` gives the app when the person is done,
 * and what the person did with it. `done` sends the same files in the same
 * order as its first argument.
 */
export interface PhotoCaptureItem {
    file: File;
    /** `true` when the person drew, wrote, blurred or cropped the photo in the editor: `file` is then the edited photo. */
    edited: boolean;
}

/* ---------- The texts (src/camera/cameraTexts.ts) ---------- */

/**
 * The texts of the camera and the photo editor (SIGN-2195): one file per
 * language in `texts/`, named after the language code — the same way as the
 * procedure document's and the contact register's texts. They came with the
 * camera and the editor from Sign's customer intake (SIGN-1892, SIGN-1893,
 * SIGN-1959), so Sign keeps its words when it moves to the shared parts. The
 * code has no list of languages: the files are the list, and a language
 * without a file gets the source language (English). A text with a
 * placeholder (`{n}`, `{status}`) is filled with `fillCameraText`; a text
 * that depends on a count has one form per plural category of the language
 * (Polish: one, few, many, other) and is picked with `pluralCameraText`.
 */
/** The forms of a text that depends on a count, by the language's plural categories (`Intl.PluralRules`). */
export type CameraPluralText = {
    other: string;
} & Partial<Record<'zero' | 'one' | 'two' | 'few' | 'many', string>>;
export interface CameraTexts {
    camera: {
        title: string;
        close: string;
        /** «Done» when there is at least one photo. */
        done: string;
        /** «Not now» before the first photo. */
        notNow: string;
        viewfinder: string;
        shutter: string;
        gallery: string;
        flip: string;
        chooseFiles: string;
        /** The phone's own camera, when the page has none. */
        takePhotos: string;
        keep: string;
        empty: string;
        /** `{count}`. */
        count: CameraPluralText;
        shotsLabel: string;
        /** `{n}`, `{status}`. */
        shot: string;
        /** `{n}`. */
        removeShot: string;
        status: Record<'checking' | 'ok' | 'retake' | 'uploading' | 'uploaded' | 'good', string>;
        edit: Record<'label' | 'pen' | 'arrow' | 'text' | 'blur', string>;
        voice: Record<'mute' | 'unmute', string>;
        /** What the bubble says about a photo the phone found blurry, dark or too bright. */
        device: Record<'blurry' | 'dark' | 'bright', string>;
        video: {
            modeLabel: string;
            modePhoto: string;
            modeVideo: string;
            record: string;
            stop: string;
            /** `{elapsed}`, `{max}`. */
            timer: string;
            notRecordingYet: string;
            tapToStart: string;
            othersLabel: string;
            takePhotos: string;
            upload: string;
            later: string;
            /** `{status}`. */
            shot: string;
            remove: string;
            count: string;
            /** `{count}`. */
            countWithPhotos: CameraPluralText;
            tooShort: string;
            /** `{limit}`. */
            limitReached: string;
        };
    };
    photoEditor: {
        title: string;
        loading: string;
        canvas: string;
        skip: string;
        use: string;
        undo: string;
        remove: string;
        trash: string;
        toolsLabel: string;
        tools: Record<'pen' | 'text' | 'emoji' | 'blur' | 'crop', string>;
        drawKinds: Record<'free' | 'arrow' | 'ring' | 'rect', string>;
        colors: Record<'white' | 'black' | 'red' | 'yellow' | 'green' | 'blue', string>;
        sizes: Record<'thin' | 'medium' | 'thick', string>;
        blurSizes: Record<'narrow' | 'wide', string>;
        crop: Record<'rotate' | 'reset' | 'done', string>;
        text: {
            done: string;
            placeholder: string;
            input: string;
            styleLabel: string;
            styles: Record<'bar' | 'big' | 'pill', string>;
        };
        sheet: Record<'labels' | 'emoji' | 'close', string>;
        /** The labels the editor offers when the app gives none of its own. */
        labels: Record<'here' | 'leak' | 'replace' | 'paint' | 'damp' | 'dontTouch' | 'old', string>;
    };
}
/** The language codes the camera has texts for. */
export declare const cameraTextLocales: () => string[];
/** The texts in the user's language: the language's own file, else the main language's (`pt` for `pt-BR`), else the source language. */
export declare const cameraTexts: (locale?: string | null) => CameraTexts;
/** Puts the values into the placeholders of a text (`{n}`). A placeholder without a value is left as it is. */
export declare const fillCameraText: (template: string, values: Record<string, string | number>) => string;
/** The form of a counted text for `count` in the language's plural rules, with `{count}` filled in. */
export declare const pluralCameraText: (forms: CameraPluralText, count: number, locale?: string | null) => string;

/* ---------- The components ---------- */

export type NkCameraProps = {
    /** Språket tekstene vises på. */
    locale?: string | null;
    /** Hvem som sier det boblen sier (Sign: firmanavnet). Tom = ingen overskrift i boblen. */
    speaker?: string;
    /** Det boblen over bildet sier akkurat nå. Tom = ingen boble. */
    message?: string;
    /** Boblen gjelder et bilde som bør tas på nytt: «Behold bildet» vises. */
    canKeep?: boolean;
    shots: CameraShot[];
    errorMessage?: string;
    /**
     * `auto` åpner telefonens kamera. `simulated` (demo) viser et tegnet rom,
     * og `fallback` (demo) viser reserven uten kamera. I demo brukes det
     * tegnede rommet også når `auto` ikke får noe kamera.
     */
    mode?: 'auto' | 'simulated' | 'fallback';
    demo?: boolean;
    /** Kameraet kan også ta et kort videoopptak (SIGN-1893). */
    videoEnabled?: boolean;
    /**
     * Så langt kan et opptak være, i sekunder (SIGN-1860). Lastes videoen opp
     * i biter mens brukeren filmer, er grensen romslig; ellers gjelder den
     * korte grensen én opplasting gjennom API-et tåler.
     */
    videoMaxSeconds?: number;
    /** Det kameraet åpner i. Data fra appen, aldri et valg her. */
    initialCapture?: CameraCaptureMode;
    /**
     * Lydsporet til opptaket: en kopi av en mikrofon appen alt har åpen, eller
     * en egen (`openRecordingMicrophone`). `null` gir opptak uten lyd.
     */
    recordingAudio?: () => Promise<MediaStreamTrack | null>;
    /**
     * En stemme sier det boblen spør om (Sign, SIGN-1860 punkt 44). Da har
     * kameraet en knapp for å slå lyden av, samme lyd av/på som i samtalen.
     */
    voice?: boolean;
    voiceMuted?: boolean;
    /** Filtypene galleriet (og reserven uten kamera) tar, som `accept` på en filvelger. */
    accept?: string;
    /** Galleriet tar flere filer om gangen. */
    multiple?: boolean;
};
export declare const NkCamera: import("vue").DefineComponent<NkCameraProps, {}, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    video: (video: CameraVideo) => any;
    done: () => any;
    capture: (capture: CameraCapture) => any;
    remove: (shotId: string) => any;
    recording: (active: boolean) => any;
    gallery: (files: File[]) => any;
    keep: () => any;
    availability: (availability: CameraAvailability) => any;
    captureMode: (mode: CameraCaptureMode) => any;
    videoDiscarded: () => any;
    videoLimitReached: () => any;
    videoStarted: (recording: {
        fileName: string;
    }) => any;
    videoChunk: (chunk: Blob) => any;
    edit: (shotId: string, tool: PhotoEditorInitialTool) => any;
    toggleVoice: () => any;
}, string, import("vue").PublicProps, Readonly<NkCameraProps> & Readonly<{
    onVideo?: ((video: CameraVideo) => any) | undefined;
    onDone?: (() => any) | undefined;
    onCapture?: ((capture: CameraCapture) => any) | undefined;
    onRemove?: ((shotId: string) => any) | undefined;
    onRecording?: ((active: boolean) => any) | undefined;
    onGallery?: ((files: File[]) => any) | undefined;
    onKeep?: (() => any) | undefined;
    onAvailability?: ((availability: CameraAvailability) => any) | undefined;
    onCaptureMode?: ((mode: CameraCaptureMode) => any) | undefined;
    onVideoDiscarded?: (() => any) | undefined;
    onVideoLimitReached?: (() => any) | undefined;
    onVideoStarted?: ((recording: {
        fileName: string;
    }) => any) | undefined;
    onVideoChunk?: ((chunk: Blob) => any) | undefined;
    onEdit?: ((shotId: string, tool: PhotoEditorInitialTool) => any) | undefined;
    onToggleVoice?: (() => any) | undefined;
}>, {
    message: string;
    multiple: boolean;
    accept: string;
    locale: string | null;
    mode: "auto" | "simulated" | "fallback";
    errorMessage: string;
    speaker: string;
    canKeep: boolean;
    demo: boolean;
    videoEnabled: boolean;
    videoMaxSeconds: number;
    initialCapture: CameraCaptureMode;
    recordingAudio: () => Promise<MediaStreamTrack | null>;
    voice: boolean;
    voiceMuted: boolean;
}, {}, {}, {}, string, import("vue").ComponentProvideOptions, false, {}, any>;

export type NkPhotoEditorProps = {
    /** Bildet som skal redigeres. */
    image: File | Blob;
    /** Språkkoden tekstene vises på (brukerens språk, eller kundens i Signs kundeinntak). */
    locale?: string | null;
    /**
     * Merkelappene brukeren kan velge. De er data fra den som åpner redigereren
     * (bedriftens egne, på brukerens språk). Uten dem vises standardsettet fra
     * språkfilene; en tom liste skjuler merkelappene.
     */
    labels?: PhotoEditorLabel[];
    /**
     * Verktøyet redigereren åpner med (SIGN-1860): den som åpner den fra et
     * bestemt valg — «Pil» ved bildet i kameraet — lander rett i det. Uten
     * verdi åpner den som før, uten noe verktøy valgt.
     */
    initialTool?: PhotoEditorInitialTool;
    /**
     * Det kunden er bedt om å vise (SIGN-1860): når samtalen spør «Kan du
     * vise på bildet hvor det lekker?», står spørsmålet over bildet mens
     * kunden tegner. Teksten vises som den er.
     */
    hint?: string;
};
type NkPhotoEditorSlots = {
    /**
     * Bildene kunden kan bytte mellom (SIGN-1860): den som åpner redigereren
     * legger miniatyrene her, og bytter `image` selv. Raden står over
     * «Hopp over» / «Bruk bildet» og viker for beskjæring og søppelbøtta.
     */
    photos?: () => unknown;
};
declare const NkPhotoEditorBase: import("vue").DefineComponent<NkPhotoEditorProps, {}, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    use: (result: PhotoEditorResult) => any;
    skip: (original: File | Blob) => any;
}, string, import("vue").PublicProps, Readonly<NkPhotoEditorProps> & Readonly<{
    onUse?: ((result: PhotoEditorResult) => any) | undefined;
    onSkip?: ((original: File | Blob) => any) | undefined;
}>, {}, {}, {}, {}, string, import("vue").ComponentProvideOptions, false, {}, any>;
export declare const NkPhotoEditor: NkPhotoEditorWithSlots<typeof NkPhotoEditorBase, NkPhotoEditorSlots>;
type NkPhotoEditorWithSlots<T, S> = T & {
    new (): {
        $slots: S;
    };
};

export type NkPhotoCaptureProps = {
    /** Språket tekstene vises på. */
    locale?: string | null;
    /** Den lille overskriften i boblen: hva bildet hører til (for eksempel skjemaets navn). Tom = ingen overskrift. */
    title?: string;
    /** Boblens tekst: det man tar bilde av (for eksempel sjekkpunktet). Tom = ingen boble før telefonen har noe å si. */
    message?: string;
    /** Kameraet kan også ta et kort videoopptak (SIGN-1893). */
    video?: boolean;
    /** Så langt kan et opptak være, i sekunder. */
    videoMaxSeconds?: number;
    /** Filtypene galleriet tar, som `accept` på en filvelger. */
    accept?: string;
    /** Flere bilder (standard). `false`: ett bilde — et nytt bilde erstatter det som er tatt. */
    multiple?: boolean;
    /** Merkelappene i redigereren; uten dem standardsettet fra språkfilene. */
    labels?: PhotoEditorLabel[];
    /** `simulated` (Storybook, demo) viser et tegnet rom; `fallback` viser filvalget uten kamera. */
    mode?: 'auto' | 'simulated' | 'fallback';
};
export declare const NkPhotoCapture: import("vue").DefineComponent<NkPhotoCaptureProps, {}, {}, {}, {}, import("vue").ComponentOptionsMixin, import("vue").ComponentOptionsMixin, {
    done: (files: File[], items: PhotoCaptureItem[]) => any;
}, string, import("vue").PublicProps, Readonly<NkPhotoCaptureProps> & Readonly<{
    onDone?: ((files: File[], items: PhotoCaptureItem[]) => any) | undefined;
}>, {
    message: string;
    title: string;
    video: boolean;
    multiple: boolean;
    labels: PhotoEditorLabel[];
    accept: string;
    locale: string | null;
    mode: "auto" | "simulated" | "fallback";
    videoMaxSeconds: number;
}, {}, {}, {}, string, import("vue").ComponentProvideOptions, false, {}, any>;

// Only what is exported above is part of the entry.
export {}
