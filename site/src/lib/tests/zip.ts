import { crc32, deflateRawSync } from "node:zlib";

export type ZipEntry = { path: string; contents: Uint8Array };

const VERSION = 20;
const UNIX = 3 << 8;
const UTF8_NAMES = 1 << 11;
const DEFLATE = 8;
// The first date that the format has, so that the same files always give the same archive.
const DATE = (1 << 5) | 1;
const FILE_MODE = 0o100644;

/** Packs files into a zip archive. It has no support for archives over 4 GB or 65,535 files. */
export function createZip(entries: readonly ZipEntry[]): Uint8Array {
    const files: Buffer[] = [];
    const directory: Buffer[] = [];
    let offset = 0;

    for (const { path, contents } of entries) {
        const name = Buffer.from(path);
        const data = deflateRawSync(contents, { level: 9 });

        // The fields that the header of a file and its entry in the directory at the end have in common.
        const common = Buffer.alloc(26);
        common.writeUInt16LE(VERSION, 0);
        common.writeUInt16LE(UTF8_NAMES, 2);
        common.writeUInt16LE(DEFLATE, 4);
        common.writeUInt16LE(DATE, 8);
        common.writeUInt32LE(crc32(contents), 10);
        common.writeUInt32LE(data.length, 14);
        common.writeUInt32LE(contents.length, 18);
        common.writeUInt16LE(name.length, 22);

        const start = Buffer.alloc(6);
        start.write("PK\x01\x02", "latin1");
        start.writeUInt16LE(UNIX | VERSION, 4);
        const end = Buffer.alloc(14);
        end.writeUInt32LE((FILE_MODE << 16) >>> 0, 6);
        end.writeUInt32LE(offset, 10);

        const file = Buffer.concat([Buffer.from("PK\x03\x04", "latin1"), common, name, data]);
        files.push(file);
        directory.push(start, common, end, name);
        offset += file.length;
    }

    const directoryLength = directory.reduce((length, part) => length + part.length, 0);
    const end = Buffer.alloc(22);
    end.write("PK\x05\x06", "latin1");
    end.writeUInt16LE(entries.length, 8);
    end.writeUInt16LE(entries.length, 10);
    end.writeUInt32LE(directoryLength, 12);
    end.writeUInt32LE(offset, 16);
    return Buffer.concat([...files, ...directory, end]);
}
