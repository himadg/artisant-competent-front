import { signal } from '@angular/core';

/** Fichiers choisis localement mais pas encore uploadés, avec leur URL de prévisualisation. */
export class StagedFiles {
  readonly files = signal<File[]>([]);
  readonly previews = signal<string[]>([]);

  add(file: File): void {
    this.files.update((files) => [...files, file]);
    this.previews.update((urls) => [...urls, URL.createObjectURL(file)]);
  }

  remove(index: number): void {
    URL.revokeObjectURL(this.previews()[index]);
    this.files.update((files) => files.filter((_, i) => i !== index));
    this.previews.update((urls) => urls.filter((_, i) => i !== index));
  }

  clear(): void {
    for (const url of this.previews()) URL.revokeObjectURL(url);
    this.files.set([]);
    this.previews.set([]);
  }
}
