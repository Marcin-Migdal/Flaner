import React, { useId, useRef, useState, useEffect } from "react";
import { Image as ImageIcon, ImageUp, UploadCloud, Trash2, Loader2, Crop } from "lucide-react";
import { cn, ONE_KB, ONE_MB } from "@flaner/shared/utils";
import { 
  Field, 
  FieldLabel, 
  FieldDescription, 
  FieldError 
} from "../ui/field";
import {
  Attachment,
  AttachmentMedia,
  AttachmentContent,
  AttachmentTitle,
  AttachmentDescription,
  AttachmentActions,
  AttachmentAction,
} from "../ui/attachment";
import { Button } from "../ui/button";
import { useUiTranslations } from "../../hooks/useUiTranslations";
import { Avatar } from "../Avatar";
import { ImageCropperModal } from "../ImageCropperModal";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "../ui/tooltip";
import { imagePickerStyles as styles } from "./ImagePicker.styles";

export type ImagePickerProps = {
  id?: string;
  /**
   * `boxes` (default): preview box + drop zone. `row`: one compact row with a button, for phones.
   * `profile`: a person's round avatar with `children` (name, e-mail) beside it; `label` is read out, not shown.
   */
  variant?: "boxes" | "row" | "profile";
  /** Shown instead of the photo in `row` and `profile`, e.g. the initials; by default an image icon in `row`. */
  fallback?: React.ReactNode;
  /** Text beside the avatar, `profile` only. */
  children?: React.ReactNode;
  value?: File | string | null;
  onChange?: (value: File | null) => void;
  minResolution?: { width: number; height: number };
  maxResolution?: { width: number; height: number };
  minSize?: number; // in bytes
  maxSize?: number; // in bytes
  label?: string;
  description?: string;
  error?: string;
  disabled?: boolean;
  containerClassName?: string;
  labelClassName?: string;
  enableCrop?: boolean;
  cropShape?: "round" | "rect";
  cropAspect?: number;
  cropOutputSize?: { width: number; height: number };
}

const formatSize = (bytes: number): string => {
  if (bytes >= ONE_MB) return `${(bytes / ONE_MB).toFixed(1)} MB`;
  return `${(bytes / ONE_KB).toFixed(1)} KB`;
};

const isInternalEditableImage = (url: string | null): boolean => {
  if (!url) return false;
  // Local object URLs or base64 data URIs
  if (url.startsWith("blob:") || url.startsWith("data:")) return true;
  // Images hosted in our Cloudinary account have guaranteed CORS support
  if (url.includes("cloudinary.com")) return true;
  return false;
};

const compressImageToSize = (file: File, maxSize: number): Promise<File> => {
  return new Promise((resolve) => {
    if (file.size <= maxSize) {
      resolve(file);
      return;
    }

    const img = new Image();
    const url = URL.createObjectURL(file);

    img.onload = async () => {
      URL.revokeObjectURL(url);
      let width = img.naturalWidth;
      let height = img.naturalHeight;

      const mimeType = file.type === "image/webp" || file.type === "image/png" ? "image/webp" : "image/jpeg";
      const fileExtension = mimeType === "image/webp" ? "webp" : "jpg";
      const newFileName = file.name.replace(/\.[^/.]+$/, "") + `.${fileExtension}`;

      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d");

      if (!ctx) {
        resolve(file);
        return;
      }

      let bestBlob: Blob | null = null;
      let scaleIterations = 0;
      const maxScaleIterations = 4;

      while (scaleIterations <= maxScaleIterations) {
        canvas.width = width;
        canvas.height = height;
        ctx.clearRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        let localBestBlob: Blob | null = null;
        let minQuality = 0.1;
        let maxQuality = 0.95;
        let quality = 0.9;

        // Binary search for optimal quality
        for (let i = 0; i < 6; i++) {
          quality = (minQuality + maxQuality) / 2;
          const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, mimeType, quality));

          if (!blob) break;

          if (blob.size <= maxSize) {
            localBestBlob = blob;
            bestBlob = blob;
            minQuality = quality; // Try pushing for higher quality
          } else {
            maxQuality = quality; // Need lower quality
          }
        }

        if (localBestBlob) {
          // Found a fit at the current resolution!
          break;
        } else {
          // Even at minQuality, it's too big. Scale down resolution and try again.
          width = Math.floor(width * 0.8);
          height = Math.floor(height * 0.8);
          scaleIterations++;
        }
      }

      if (bestBlob) {
        const compressedFile = new File([bestBlob], newFileName, {
          type: mimeType,
          lastModified: Date.now(),
        });
        resolve(compressedFile);
      } else {
        resolve(file);
      }
    };

    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(file);
    };

    img.src = url;
  });
};

export const ImagePicker = React.forwardRef<HTMLInputElement, ImagePickerProps>(
  (
    {
      id: customId,
      variant = "boxes",
      fallback,
      children,
      value,
      onChange,
      minResolution,
      maxResolution,
      minSize,
      maxSize,
      label,
      description,
      error,
      disabled,
      containerClassName,
      labelClassName,
      enableCrop,
      cropShape,
      cropAspect,
      cropOutputSize,
    },
    ref
  ) => {
    const defaultId = useId();
    const inputId = customId || defaultId;
    const fileInputRef = useRef<HTMLInputElement>(null);

    const [localError, setLocalError] = useState<string | null>(null);
    const [isDragging, setIsDragging] = useState(false);
    const [previewUrl, setPreviewUrl] = useState<string | null>(null);
    const [isCompressing, setIsCompressing] = useState(false);

    const shouldCrop = enableCrop ?? (cropShape !== undefined);
    const [isCropperOpen, setIsCropperOpen] = useState(false);
    const [cropSourceUrl, setCropSourceUrl] = useState<string | null>(null);

    const { t } = useUiTranslations();

    // Revoke object URL for cropper source when changed or unmounted
    useEffect(() => {
      return () => {
        if (cropSourceUrl && cropSourceUrl.startsWith("blob:")) {
          URL.revokeObjectURL(cropSourceUrl);
        }
      };
    }, [cropSourceUrl]);

    // Sync file preview object URLs
    useEffect(() => {
      let url: string | null = null;
      if (value instanceof File) {
        url = URL.createObjectURL(value);
        setPreviewUrl(url);
      } else if (typeof value === "string") {
        setPreviewUrl(value);
      } else {
        setPreviewUrl(null);
      }

      return () => {
        if (url) {
          URL.revokeObjectURL(url);
        }
      };
    }, [value]);

    const validateAndProcessFile = async (file: File) => {
      setLocalError(null);

      // 1. File Type check
      if (!file.type.startsWith("image/")) {
        setLocalError(t("imagePicker.invalidFileType"));
        return;
      }

      // 2. Min Size check
      if (minSize !== undefined && file.size < minSize) {
        setLocalError(t("imagePicker.fileTooSmall", { size: formatSize(minSize) }));
        return;
      }

      // 3. Compress if maxSize is specified and file exceeds maxSize
      let processedFile = file;
      if (maxSize !== undefined && processedFile.size > maxSize) {
        setIsCompressing(true);
        try {
          processedFile = await compressImageToSize(processedFile, maxSize);
        } finally {
          setIsCompressing(false);
        }
        if (processedFile.size > maxSize) {
          setLocalError(t("imagePicker.fileTooLarge", { size: formatSize(maxSize) }));
          return;
        }
      }

      // 4. Resolution check (async loading)
      if (minResolution !== undefined || maxResolution !== undefined) {
        const checkResolution = (): Promise<string | null> => {
          return new Promise((resolve) => {
            const reader = new FileReader();
            reader.onload = (e: ProgressEvent<FileReader>) => {
              const img = new Image();
              img.onload = () => {
                if (minResolution) {
                  if (img.naturalWidth < minResolution.width || img.naturalHeight < minResolution.height) {
                    resolve(
                      t("imagePicker.resolutionTooSmall", { res: `${minResolution.width}x${minResolution.height}px` })
                    );
                    return;
                  }
                }
                if (maxResolution) {
                  if (img.naturalWidth > maxResolution.width || img.naturalHeight > maxResolution.height) {
                    resolve(
                      t("imagePicker.resolutionTooLarge", { res: `${maxResolution.width}x${maxResolution.height}px` })
                    );
                    return;
                  }
                }
                resolve(null);
              };
              img.onerror = () => {
                resolve(t("imagePicker.dimensionReadError"));
              };
              if (typeof e.target?.result === "string") img.src = e.target.result;
            };
            reader.onerror = () => {
              resolve(t("imagePicker.fileLoadError"));
            };
            reader.readAsDataURL(processedFile);
          });
        };

        const resError = await checkResolution();
        if (resError) {
          setLocalError(resError);
          return;
        }
      }

      // If all validations pass
      if (onChange) {
        onChange(processedFile);
      }
    };

    const handleSelectedFile = (file: File) => {
      setLocalError(null);

      // 1. File Type check
      if (!file.type.startsWith("image/")) {
        setLocalError(t("imagePicker.invalidFileType"));
        return;
      }

      if (shouldCrop) {
        if (cropSourceUrl && cropSourceUrl.startsWith("blob:")) {
          URL.revokeObjectURL(cropSourceUrl);
        }
        const url = URL.createObjectURL(file);
        setCropSourceUrl(url);
        setIsCropperOpen(true);
      } else {
        validateAndProcessFile(file);
      }
    };

    const handleCropComplete = (croppedFile: File) => {
      validateAndProcessFile(croppedFile);
    };

    const handleOpenCropper = (e: React.MouseEvent) => {
      e.stopPropagation();
      if (!previewUrl || !isInternalEditableImage(previewUrl)) return;
      setCropSourceUrl(previewUrl);
      setIsCropperOpen(true);
    };

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      // Emptied, so that picking the same file again (after a cancel or an undo) is a change too
      e.target.value = "";
      if (file) {
        handleSelectedFile(file);
      }
    };

    const handleDragOver = (e: React.DragEvent) => {
      if (isCompressing || disabled) return;
      e.preventDefault();
      setIsDragging(true);
    };

    const handleDragLeave = (e: React.DragEvent) => {
      // Onto another part of the same drop target
      if (e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget)) return;
      setIsDragging(false);
    };

    const handleDrop = (e: React.DragEvent) => {
      if (isCompressing || disabled) return;
      e.preventDefault();
      setIsDragging(false);
      const file = e.dataTransfer.files?.[0];
      if (file) {
        handleSelectedFile(file);
      }
    };

    const triggerFileSelect = () => {
      if (isCompressing || disabled) return;
      fileInputRef.current?.click();
    };

    const handleRemove = (e: React.MouseEvent) => {
      e.stopPropagation();
      setLocalError(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
      if (onChange) {
        onChange(null);
      }
    };

    const activeError = error || localError;

    // Get metadata display details for preview Card
    const getAttachmentMetadata = () => {
      if (value instanceof File) {
        return {
          title: value.name,
          desc: formatSize(value.size),
        };
      }
      if (typeof value === "string") {
        const cleanName = value.split("/").pop()?.split("?")[0] || t("imagePicker.networkImageDefaultName");
        return {
          title: cleanName,
          desc: t("imagePicker.cloudImageDesc"),
        };
      }
      return {
        title: t("imagePicker.noImageSelectedTitle"),
        desc: t("imagePicker.noImageSelectedDesc"),
      };
    };

    const meta = getAttachmentMetadata();
    const isRow = variant === "row";
    const isProfile = variant === "profile";
    const hasLargeActions = isRow || isProfile;
    const canCropPhoto = isInternalEditableImage(previewUrl);
    const actionSize = hasLargeActions ? "size-10" : "size-7";
    const actionIconSize = hasLargeActions ? "size-4" : "size-3.5";

    const fileInput = (
      <input
        type="file"
        ref={(node) => {
          fileInputRef.current = node;
          if (typeof ref === "function") ref(node);
          else if (ref) ref.current = node;
        }}
        onChange={handleFileChange}
        onClick={(e) => e.stopPropagation()}
        accept="image/*"
        disabled={disabled}
        className="hidden"
        id={inputId}
        aria-label={isProfile ? label : undefined}
      />
    );

    const photoActions = (
      <>
        {shouldCrop && (
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <AttachmentAction
                  variant="ghost"
                  size="icon"
                  type="button"
                  aria-label={t("imagePicker.editCropTooltip")}
                  onClick={canCropPhoto ? handleOpenCropper : undefined}
                  aria-disabled={!canCropPhoto}
                  disabled={isCompressing || disabled}
                  className={cn(
                    "rounded-lg transition-colors",
                    actionSize,
                    canCropPhoto
                      ? "hover:bg-accent/60 text-muted-foreground hover:text-foreground cursor-pointer"
                      : "opacity-40 cursor-not-allowed text-muted-foreground hover:bg-transparent"
                  )}
                >
                  <Crop className={actionIconSize} />
                </AttachmentAction>
              </TooltipTrigger>
              <TooltipContent className="max-w-[240px] text-center text-xs">
                {canCropPhoto
                  ? t("imagePicker.editCropTooltip")
                  : t("imagePicker.externalAvatarCropDisabledTooltip")}
              </TooltipContent>
            </Tooltip>
          </TooltipProvider>
        )}
        <AttachmentAction
          variant="ghost"
          size="icon"
          type="button"
          aria-label={t("imagePicker.remove")}
          onClick={handleRemove}
          disabled={isCompressing || disabled}
          className={cn(
            "hover:bg-destructive/10 hover:text-destructive text-muted-foreground cursor-pointer rounded-lg transition-colors",
            actionSize
          )}
        >
          <Trash2 className={actionIconSize} />
        </AttachmentAction>
      </>
    );

    const getRowDescription = () => {
      if (isCompressing) return t("imagePicker.compressing");
      if (isDragging) return t("imagePicker.dropzoneActiveText");
      return description ?? t("imagePicker.acceptedFormatsDesc");
    };

    const chooseLabel = t(previewUrl ? "imagePicker.change" : "imagePicker.choose");

    const row = (
      <div
        className={cn(styles.row, isDragging && styles.rowDragging)}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        {fileInput}
        <div className={styles.rowTile}>
          {previewUrl ? (
            <img src={previewUrl} alt={label ?? ""} className={styles.rowPhoto} />
          ) : (
            (fallback ?? <ImageIcon aria-hidden="true" className="size-6" />)
          )}
        </div>
        <div className={styles.rowBody}>
          <div className={cn(styles.rowText, previewUrl && styles.rowTextWithPhoto)}>
            {label && (
              <FieldLabel htmlFor={inputId} className={labelClassName}>
                {label}
              </FieldLabel>
            )}
            <span className={styles.rowDescription}>{getRowDescription()}</span>
          </div>
          <div className={styles.rowActions}>
            <Button
              type="button"
              variant="outline"
              className={styles.rowButton}
              aria-label={label ? `${chooseLabel}: ${label}` : undefined}
              isBusy={isCompressing}
              disabled={disabled}
              onClick={triggerFileSelect}
            >
              <ImageUp aria-hidden="true" />
              {chooseLabel}
            </Button>
            {previewUrl && photoActions}
          </div>
        </div>
      </div>
    );

    const profile = (
      <div
        className={cn(styles.profile, isDragging && styles.profileDragging)}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        {fileInput}
        <div className={styles.profileIdentity}>
          <Avatar name="" src={previewUrl} alt={label} className={styles.profileAvatar} fallbackClassName={styles.profileFallback}>
            {fallback}
          </Avatar>
          <div className={styles.profileText}>{children}</div>
        </div>
        {isDragging ? (
          <span className={styles.profileDrop}>{t("imagePicker.dropPhotoActive")}</span>
        ) : (
          <div className={styles.profileActions}>
            <div className={styles.profileButtons}>
              <Button
                type="button"
                variant="outline"
                size="lg"
                className={styles.profileButton}
                isBusy={isCompressing}
                disabled={disabled}
                onClick={triggerFileSelect}
              >
                <ImageUp aria-hidden="true" />
                {t(previewUrl ? "imagePicker.changePhoto" : "imagePicker.addPhoto")}
              </Button>
              {previewUrl && photoActions}
            </div>
            <span className={styles.profileHint}>{t("imagePicker.dropPhotoHint")}</span>
          </div>
        )}
      </div>
    );

    return (
      <Field className={containerClassName}>
        {isProfile ? (
          profile
        ) : isRow ? (
          row
        ) : (
          <>
            {label && (
              <FieldLabel htmlFor={inputId} className={labelClassName}>
                {label}
              </FieldLabel>
            )}

            <div className="flex flex-col sm:flex-row gap-4 w-full">
              {/* Left Column: Preview / Current state Card */}
              <div className="flex-1 w-full min-w-[200px]">
                {previewUrl ? (
                  <Attachment state="done" className="w-full flex items-center justify-between border-solid p-2.5 h-full">
                    <AttachmentMedia variant="image" className="relative group h-16! w-16! sm:h-20! sm:w-20! shrink-0">
                      <img src={previewUrl} alt="Thumbnail Preview" className="h-full w-full object-cover rounded-lg" />
                    </AttachmentMedia>
                    <AttachmentContent className="ml-2 select-none min-w-0 flex-1">
                      <AttachmentTitle className="text-foreground max-w-full truncate">{meta.title}</AttachmentTitle>
                      <AttachmentDescription className="text-muted-foreground truncate">{meta.desc}</AttachmentDescription>
                    </AttachmentContent>

                    <AttachmentActions className="flex flex-col gap-1 shrink-0 self-center justify-center ml-2">
                      {photoActions}
                    </AttachmentActions>
                  </Attachment>
                ) : (
                  <Attachment state="idle" className="w-full flex items-center justify-between p-2.5 h-full border-dashed">
                    <AttachmentMedia variant="icon" className="bg-accent/40 text-muted-foreground">
                      <ImageIcon className="size-4" />
                    </AttachmentMedia>
                    <AttachmentContent className="ml-1 select-none">
                      <AttachmentTitle className="text-muted-foreground">{meta.title}</AttachmentTitle>
                      <AttachmentDescription>{meta.desc}</AttachmentDescription>
                    </AttachmentContent>
                  </Attachment>
                )}
              </div>

              {/* Right Column: Dropzone */}
              <div
                role="button"
                tabIndex={disabled ? -1 : 0}
                aria-disabled={disabled}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                onClick={triggerFileSelect}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    triggerFileSelect();
                  }
                }}
                className={cn(
                  "flex-1 w-full border-2 border-dashed border-border bg-card/10 hover:bg-card/30 hover:border-accent rounded-xl flex flex-col items-center justify-center p-6 cursor-pointer transition-all duration-200 text-center select-none min-h-[96px]",
                  isDragging && "border-brand bg-brand/5 scale-[1.01]",
                  isCompressing && "opacity-70 cursor-wait pointer-events-none",
                  disabled && "opacity-50 cursor-not-allowed pointer-events-none"
                )}
              >
                {fileInput}
                {isCompressing ? (
                  <>
                    <Loader2 className="size-6 text-brand-text animate-spin mb-2" />
                    <span className="text-xs font-semibold text-foreground/80">
                      {t("imagePicker.compressing")}
                    </span>
                  </>
                ) : (
                  <>
                    <UploadCloud className={cn("size-6 text-muted-foreground mb-2 transition-colors", isDragging && "text-brand-text")} />
                    <span className="text-xs font-semibold text-foreground/80">
                      {isDragging ? t("imagePicker.dropzoneActiveText") : t("imagePicker.dropzoneIdleText")}
                    </span>
                    <span className="text-3xs text-muted-foreground mt-0.5">
                      {t("imagePicker.acceptedFormatsDesc")}
                    </span>
                  </>
                )}
              </div>
            </div>

            {description && <FieldDescription>{description}</FieldDescription>}
          </>
        )}
        {activeError && <FieldError>{activeError}</FieldError>}

        {shouldCrop && (
          <ImageCropperModal
            open={isCropperOpen}
            onOpenChange={setIsCropperOpen}
            imageSrc={cropSourceUrl}
            cropShape={cropShape ?? "round"}
            aspect={cropAspect ?? 1}
            outputSize={cropOutputSize}
            onCropComplete={handleCropComplete}
            onCancel={() => {
              if (!value && fileInputRef.current) {
                fileInputRef.current.value = "";
              }
            }}
          />
        )}
      </Field>
    );
  }
);

ImagePicker.displayName = "ImagePicker";
export default ImagePicker;
