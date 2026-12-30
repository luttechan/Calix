//! The device file pickers use the same labels as the reader.
pub(super) struct Titles {
    pub open: &'static str,
    pub documents: &'static str,
    pub books: &'static str,
    pub save: &'static str,
    pub merge: &'static str,
}

pub(super) fn titles() -> Titles {
    localized(super::window_language().as_deref())
}

fn localized(language: Option<&str>) -> Titles {
    match language {
        Some("de") => Titles {
            open: "Dokument öffnen",
            documents: "Unterstützte Dokumente",
            books: "E-Books und Texte",
            save: "Als neue Datei speichern",
            merge: "PDF zum Zusammenführen hinzufügen",
        },
        Some("es") => Titles {
            open: "Abrir documento",
            documents: "Documentos compatibles",
            books: "Libros electrónicos y textos",
            save: "Guardar como archivo nuevo",
            merge: "Añadir PDF para combinar",
        },
        Some("fr") => Titles {
            open: "Ouvrir le document",
            documents: "Documents pris en charge",
            books: "Livres numériques et textes",
            save: "Enregistrer dans un nouveau fichier",
            merge: "Ajouter un PDF à fusionner",
        },
        Some("pt-BR") => Titles {
            open: "Abrir documento",
            documents: "Documentos compatíveis",
            books: "Livros digitais e textos",
            save: "Salvar como novo arquivo",
            merge: "Adicionar PDF para mesclar",
        },
        Some("vi") => Titles {
            open: "Mở tài liệu",
            documents: "Tài liệu được hỗ trợ",
            books: "Sách điện tử và văn bản",
            save: "Lưu thành tệp mới",
            merge: "Thêm PDF để ghép",
        },
        Some("ru") => Titles {
            open: "Открыть документ",
            documents: "Поддерживаемые документы",
            books: "Электронные книги и тексты",
            save: "Сохранить как новый файл",
            merge: "Добавить PDF для объединения",
        },
        Some("ar") => Titles {
            open: "فتح المستند",
            documents: "المستندات المدعومة",
            books: "الكتب والنصوص الإلكترونية",
            save: "الحفظ في ملف جديد",
            merge: "إضافة PDF للدمج",
        },
        _ => Titles {
            open: "문서 열기",
            documents: "지원하는 문서",
            books: "전자책과 글",
            save: "새 파일로 저장",
            merge: "병합할 PDF 추가",
        },
    }
}

#[test]
fn unknown_locale_does_not_use_an_untrusted_title() {
    assert_eq!(localized(None).open, localized(Some("unknown")).open);
    assert_eq!(localized(Some("de")).open, "Dokument öffnen");
    assert_eq!(localized(Some("ar")).documents, "المستندات المدعومة");
}
