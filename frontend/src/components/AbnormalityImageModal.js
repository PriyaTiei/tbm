import React from "react";
import { Modal } from "react-bootstrap";
import PdfAttachmentList, { parseFileList } from "./common/PdfAttachmentList";

function AbnormalityImageModal({
  showModal,
  setShowModal,
  beforeImageUrl,
  afterImageUrl,
  beforePdfs,
  afterPdfs,
}) {
  const handleClose = () => setShowModal(false);
  const beforePdfList = parseFileList(beforePdfs);
  const afterPdfList = parseFileList(afterPdfs);

  return (
    <Modal show={showModal} onHide={handleClose} size="lg" centered>
      <Modal.Header closeButton>
        <Modal.Title>Abnormality Images & PDFs</Modal.Title>
      </Modal.Header>
      <Modal.Body>
        <div style={{ display: "flex", justifyContent: "space-around", gap: "1rem", flexWrap: "wrap" }}>
          <div style={{ textAlign: "center", flex: "1 1 300px" }}>
            <p><strong>Before</strong></p>
            {beforeImageUrl ? (
              <img
                src={beforeImageUrl}
                alt="Before Abnormality"
                style={{ maxWidth: "100%", maxHeight: "65vh", objectFit: "contain" }}
              />
            ) : (
              <p className="text-muted small">No image available</p>
            )}
            <PdfAttachmentList
              pdfs={beforePdfList}
              folder="abnormalityPdf"
              title="Before PDFs"
              emptyText="No before PDFs attached"
            />
          </div>

          <div style={{ textAlign: "center", flex: "1 1 300px" }}>
            <p><strong>After</strong></p>
            {afterImageUrl ? (
              <img
                src={afterImageUrl}
                alt="After Abnormality"
                style={{ maxWidth: "100%", maxHeight: "65vh", objectFit: "contain" }}
              />
            ) : (
              <p className="text-muted small">No image available</p>
            )}
            <PdfAttachmentList
              pdfs={afterPdfList}
              folder="abnormalityPdf"
              title="After PDFs"
              emptyText="No after PDFs attached"
            />
          </div>
        </div>
      </Modal.Body>
    </Modal>
  );
}

export default AbnormalityImageModal;
