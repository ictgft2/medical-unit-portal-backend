import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  Consultation,
  ConsultationDocument,
  ConsultationStatus,
} from '../infrastructure/models/consultation.schema.js';
import {
  ConsultationRequest,
  ConsultationRequestDocument,
  ConsultationRequestStatus,
  ConsultationRequestType,
} from '../infrastructure/models/consultation-request.schema.js';
import {
  MedicalHistoryEntry,
  MedicalHistoryEntryDocument,
  MedicalHistoryType,
} from '../infrastructure/models/medical-history-entry.schema.js';
import { NursingServiceRecord } from '../infrastructure/models/nursing-service-record.schema.js';
import {
  MEDICINE_AVAILABILITY_STATUSES,
  Prescription,
  PrescriptionDocument,
} from '../infrastructure/models/prescription.schema.js';
import type { MedicineAvailabilityStatus } from '../infrastructure/models/prescription.schema.js';
import { QueueEntry } from '../infrastructure/models/queue-entry.schema.js';
import { Worshipper } from '../infrastructure/models/worshipper.schema.js';
import type {
  ConsultationRequestDetails,
  CreateConsultationRequestDto,
  UpdateConsultationRequestDto,
} from '../shared/dtos/consultation-request.dto.js';
import type {
  CreateConsultationDto,
  UpdateConsultationDto,
} from '../shared/dtos/consultation.dto.js';
import type {
  CreateMedicalHistoryEntryDto,
  UpdateMedicalHistoryEntryDto,
} from '../shared/dtos/medical-history.dto.js';
import type {
  CreatePrescriptionDto,
  UpdatePrescriptionDto,
} from '../shared/dtos/prescription.dto.js';

const ACTIVE_REQUEST_STATUSES = ['requested', 'in_progress'] as const;

@Injectable()
export class ConsultationsService {
  constructor(
    @InjectModel(Consultation.name)
    private readonly consultationModel: Model<Consultation>,
    @InjectModel(ConsultationRequest.name)
    private readonly requestModel: Model<ConsultationRequest>,
    @InjectModel(Prescription.name)
    private readonly prescriptionModel: Model<Prescription>,
    @InjectModel(MedicalHistoryEntry.name)
    private readonly historyModel: Model<MedicalHistoryEntry>,
    @InjectModel(NursingServiceRecord.name)
    private readonly nursingRecordModel: Model<NursingServiceRecord>,
    @InjectModel(QueueEntry.name)
    private readonly queueModel: Model<QueueEntry>,
    @InjectModel(Worshipper.name)
    private readonly worshipperModel: Model<Worshipper>,
  ) {}

  async create(
    input: CreateConsultationDto,
    doctorId: Types.ObjectId,
  ): Promise<ConsultationDocument> {
    this.validateId(input.queueEntryId, 'Queue entry');
    const queueEntry = await this.queueModel
      .findOne({
        _id: input.queueEntryId,
        status: 'in_progress',
        isDeleted: { $ne: true },
      })
      .select('_id worshipperId')
      .exec();
    if (!queueEntry) {
      throw new NotFoundException('In-progress queue entry not found');
    }

    const existing = await this.consultationModel
      .exists({
        queueEntryId: queueEntry._id,
        isDeleted: { $ne: true },
      })
      .exec();
    if (existing) {
      throw new ConflictException(
        'A consultation already exists for this queue entry',
      );
    }

    const worshipper = await this.worshipperModel
      .findOne({
        _id: queueEntry.worshipperId,
        isDeleted: { $ne: true },
      })
      .select('_id')
      .exec();
    if (!worshipper) {
      throw new NotFoundException('Worshipper not found');
    }

    try {
      return await this.consultationModel.create({
        queueEntryId: queueEntry._id,
        worshipperId: worshipper._id,
        doctorId,
        status: 'in_progress',
        createdBy: doctorId,
        updatedBy: doctorId,
      });
    } catch (error) {
      if (this.isDuplicateKeyError(error)) {
        throw new ConflictException(
          'A consultation already exists for this queue entry',
        );
      }
      throw error;
    }
  }

  async list(worshipperId?: string): Promise<ConsultationDocument[]> {
    const filter: Record<string, unknown> = {
      isDeleted: { $ne: true },
    };
    if (worshipperId !== undefined) {
      this.validateId(worshipperId, 'Worshipper');
      filter.worshipperId = worshipperId;
    }
    return this.consultationModel.find(filter).sort({ createdAt: -1 }).exec();
  }

  async get(id: string): Promise<ConsultationDocument> {
    const consultation = await this.findConsultation(id);
    await consultation.populate([
      { path: 'worshipperId', select: 'fullName worshipperNumber' },
      { path: 'doctorId', select: 'name email' },
      { path: 'queueEntryId', select: 'queueDate queueNumber status' },
    ]);
    return consultation;
  }

  async context(id: string) {
    const consultation = await this.findConsultation(id);
    const worshipperId = consultation.worshipperId;
    const previousConsultations = await this.consultationModel
      .find({
        worshipperId,
        _id: { $ne: consultation._id },
        status: { $ne: 'cancelled' },
        isDeleted: { $ne: true },
      })
      .sort({ createdAt: -1 })
      .populate('doctorId', 'name email')
      .exec();

    const previousIds = previousConsultations.map((visit) => visit._id);
    const visitQueueEntryIds = [
      consultation.queueEntryId,
      ...previousConsultations.map((visit) => visit.queueEntryId),
    ];
    const [
      medicalHistory,
      previousRequests,
      previousPrescriptions,
      currentRequests,
      nursingRecords,
    ] = await Promise.all([
      this.historyModel
        .find({
          worshipperId,
          isDeleted: { $ne: true },
        })
        .sort({ type: 1, createdAt: -1 })
        .exec(),
      this.requestModel
        .find({
          consultationId: { $in: previousIds },
          status: 'completed',
          isDeleted: { $ne: true },
        })
        .sort({ createdAt: -1 })
        .exec(),
      this.prescriptionModel
        .find({
          consultationId: { $in: previousIds },
          isDeleted: { $ne: true },
        })
        .sort({ createdAt: -1 })
        .exec(),
      this.requestModel
        .find({
          consultationId: consultation._id,
          isDeleted: { $ne: true },
        })
        .sort({ createdAt: 1 })
        .exec(),
      this.nursingRecordModel
        .find({
          queueEntryId: { $in: visitQueueEntryIds },
          isDeleted: { $ne: true },
        })
        .sort({ performedAt: -1 })
        .exec(),
    ]);
    const completedRequests = currentRequests.filter(
      (request) => request.status === 'completed',
    );
    const outstandingRequests = currentRequests.filter(
      (request) =>
        request.status === 'requested' || request.status === 'in_progress',
    );

    const previousVisits = previousConsultations.map((visit) => ({
      consultation: visit,
      requests: previousRequests.filter(
        (request) => request.consultationId.toString() === visit._id.toString(),
      ),
      prescriptions: previousPrescriptions.filter(
        (prescription) =>
          prescription.consultationId.toString() === visit._id.toString(),
      ),
      nursingRecords: nursingRecords.filter(
        (record) =>
          record.queueEntryId.toString() === visit.queueEntryId.toString(),
      ),
    }));
    const currentNursingRecords = nursingRecords.filter(
      (record) =>
        record.queueEntryId.toString() === consultation.queueEntryId.toString(),
    );

    await consultation.populate([
      { path: 'worshipperId', select: 'fullName worshipperNumber' },
      { path: 'doctorId', select: 'name email' },
      { path: 'queueEntryId', select: 'queueDate queueNumber status' },
    ]);

    return {
      consultation,
      medicalHistory,
      previousVisits,
      completedRequests,
      outstandingRequests,
      nursingRecords: currentNursingRecords,
    };
  }

  async update(
    id: string,
    changes: UpdateConsultationDto,
    actorId: Types.ObjectId,
  ): Promise<ConsultationDocument> {
    const consultation = await this.findConsultation(id);

    for (const field of [
      'consultationNotes',
      'diagnosis',
      'treatmentPlan',
      'instructions',
    ] as const) {
      if (changes[field] !== undefined) {
        consultation[field] = this.validateOptionalText(
          changes[field],
          field,
          4000,
        );
      }
    }

    if (changes.status !== undefined) {
      this.validateConsultationTransition(consultation.status, changes.status);
      consultation.status = changes.status;
      if (changes.status === 'completed') {
        consultation.completedAt = new Date();
        consultation.completedBy = actorId;
      }
      if (changes.status === 'cancelled') {
        consultation.cancelledAt = new Date();
        consultation.cancelledBy = actorId;
      }
    }

    consultation.updatedBy = actorId;
    return consultation.save();
  }

  async delete(id: string, actorId: Types.ObjectId): Promise<void> {
    const consultation = await this.findConsultation(id);
    consultation.isDeleted = true;
    consultation.updatedBy = actorId;
    await consultation.save();
  }

  async listRequests(
    consultationId: string,
    outstandingOnly = false,
  ): Promise<ConsultationRequestDocument[]> {
    const consultation = await this.findConsultation(consultationId);
    const filter: Record<string, unknown> = {
      consultationId: consultation._id,
      isDeleted: { $ne: true },
    };
    if (outstandingOnly) {
      filter.status = { $in: ACTIVE_REQUEST_STATUSES };
    }
    return this.requestModel.find(filter).sort({ createdAt: 1 }).exec();
  }

  async createRequest(
    consultationId: string,
    input: CreateConsultationRequestDto,
    actorId: Types.ObjectId,
  ): Promise<ConsultationRequestDocument> {
    const consultation = await this.findConsultation(consultationId);
    if (consultation.status !== 'in_progress') {
      throw new ConflictException(
        'Requests can only be added to an in-progress consultation',
      );
    }
    const details = this.validateRequestDetails(input.type, input.details);
    return this.requestModel.create({
      consultationId: consultation._id,
      worshipperId: consultation.worshipperId,
      requestedBy: actorId,
      type: input.type,
      details,
      status: 'requested',
      createdBy: actorId,
      updatedBy: actorId,
    });
  }

  async updateRequest(
    consultationId: string,
    requestId: string,
    changes: UpdateConsultationRequestDto,
    actorId: Types.ObjectId,
  ): Promise<ConsultationRequestDocument> {
    const request = await this.findRequest(consultationId, requestId);
    if (
      request.type === 'laboratory' ||
      request.type === 'vital_signs' ||
      request.type === 'injection'
    ) {
      throw new ConflictException(
        'Laboratory and Nursing requests must be processed through their unit modules',
      );
    }
    if (changes.status !== undefined) {
      this.validateRequestTransition(request.status, changes.status);
      request.status = changes.status;
      if (changes.status === 'completed') {
        request.completedAt = new Date();
        request.completedBy = actorId;
      }
    }
    if (changes.resultDetails !== undefined) {
      request.resultDetails = this.validateRecord(
        changes.resultDetails,
        'Result details',
      );
    }
    if (changes.resultNotes !== undefined) {
      request.resultNotes = this.validateOptionalText(
        changes.resultNotes,
        'Result notes',
        4000,
      );
    }
    request.updatedBy = actorId;
    return request.save();
  }

  async listPrescriptions(
    consultationId: string,
  ): Promise<PrescriptionDocument[]> {
    const consultation = await this.findConsultation(consultationId);
    return this.prescriptionModel
      .find({
        consultationId: consultation._id,
        isDeleted: { $ne: true },
      })
      .sort({ createdAt: 1 })
      .exec();
  }

  async createPrescription(
    consultationId: string,
    input: CreatePrescriptionDto,
    actorId: Types.ObjectId,
  ): Promise<PrescriptionDocument> {
    const consultation = await this.findConsultation(consultationId);
    if (consultation.status !== 'in_progress') {
      throw new ConflictException(
        'Prescriptions can only be added to an in-progress consultation',
      );
    }

    const medicationName = this.validateRequiredText(
      input.medicationName,
      'Medication name',
      200,
    );
    const dose = this.validateRequiredText(input.dose, 'Dose', 200);
    const route = this.validateRequiredText(input.route, 'Route', 100);
    const frequency = this.validateRequiredText(
      input.frequency,
      'Frequency',
      200,
    );
    const duration = this.validateRequiredText(input.duration, 'Duration', 100);
    if (
      input.quantity !== undefined &&
      (!Number.isInteger(input.quantity) || input.quantity < 1)
    ) {
      throw new BadRequestException('Quantity must be a positive whole number');
    }

    return this.prescriptionModel.create({
      consultationId: consultation._id,
      worshipperId: consultation.worshipperId,
      prescribedBy: actorId,
      medicationName,
      strength: this.validateOptionalText(input.strength, 'Strength', 100),
      dose,
      route,
      frequency,
      duration,
      quantity: input.quantity,
      instructions: this.validateOptionalText(
        input.instructions,
        'Instructions',
        2000,
      ),
      status: 'active',
      createdBy: actorId,
      updatedBy: actorId,
    });
  }

  async updatePrescription(
    consultationId: string,
    prescriptionId: string,
    changes: UpdatePrescriptionDto,
    actorId: Types.ObjectId,
  ): Promise<PrescriptionDocument> {
    const prescription = await this.findPrescription(
      consultationId,
      prescriptionId,
    );
    if (changes.instructions !== undefined) {
      prescription.instructions = this.validateOptionalText(
        changes.instructions,
        'Instructions',
        2000,
      );
    }
    if (changes.status !== undefined) {
      if (
        changes.status !== 'discontinued' ||
        prescription.status !== 'active'
      ) {
        throw new ConflictException(
          'An active prescription can only be discontinued',
        );
      }
      prescription.status = 'discontinued';
      prescription.discontinuedAt = new Date();
    }
    prescription.updatedBy = actorId;
    return prescription.save();
  }

  async updatePrescriptionAvailability(
    consultationId: string,
    prescriptionId: string,
    availabilityStatus: MedicineAvailabilityStatus,
    actorId: Types.ObjectId,
  ): Promise<PrescriptionDocument> {
    if (!MEDICINE_AVAILABILITY_STATUSES.includes(availabilityStatus)) {
      throw new BadRequestException(
        'Availability status must be available or not_available',
      );
    }

    const prescription = await this.findPrescription(
      consultationId,
      prescriptionId,
    );
    if (prescription.status !== 'active') {
      throw new ConflictException(
        'Availability can only be checked for an active prescription',
      );
    }

    prescription.availabilityStatus = availabilityStatus;
    prescription.availabilityCheckedAt = new Date();
    prescription.availabilityCheckedBy = actorId;
    prescription.updatedBy = actorId;
    return prescription.save();
  }

  async listMedicalHistory(
    worshipperId: string,
  ): Promise<MedicalHistoryEntryDocument[]> {
    const worshipper = await this.findWorshipper(worshipperId);
    return this.historyModel
      .find({
        worshipperId: worshipper._id,
        isDeleted: { $ne: true },
      })
      .sort({ isCurrent: -1, type: 1, createdAt: -1 })
      .exec();
  }

  async createMedicalHistory(
    worshipperId: string,
    input: CreateMedicalHistoryEntryDto,
    actorId: Types.ObjectId,
  ): Promise<MedicalHistoryEntryDocument> {
    const worshipper = await this.findWorshipper(worshipperId);
    this.validateHistoryType(input.type);
    return this.historyModel.create({
      worshipperId: worshipper._id,
      recordedBy: actorId,
      type: input.type,
      title: this.validateRequiredText(input.title, 'Title', 200),
      details: this.validateOptionalText(input.details, 'Details', 4000),
      isCurrent: input.isCurrent ?? true,
      createdBy: actorId,
      updatedBy: actorId,
    });
  }

  async updateMedicalHistory(
    worshipperId: string,
    entryId: string,
    changes: UpdateMedicalHistoryEntryDto,
    actorId: Types.ObjectId,
  ): Promise<MedicalHistoryEntryDocument> {
    const entry = await this.findMedicalHistoryEntry(worshipperId, entryId);
    if (changes.type !== undefined) {
      this.validateHistoryType(changes.type);
      entry.type = changes.type;
    }
    if (changes.title !== undefined) {
      entry.title = this.validateRequiredText(changes.title, 'Title', 200);
    }
    if (changes.details !== undefined) {
      entry.details = this.validateOptionalText(
        changes.details,
        'Details',
        4000,
      );
    }
    if (changes.isCurrent !== undefined) {
      if (typeof changes.isCurrent !== 'boolean') {
        throw new BadRequestException('isCurrent must be a boolean');
      }
      entry.isCurrent = changes.isCurrent;
    }
    entry.updatedBy = actorId;
    return entry.save();
  }

  async deleteMedicalHistory(
    worshipperId: string,
    entryId: string,
    actorId: Types.ObjectId,
  ): Promise<void> {
    const entry = await this.findMedicalHistoryEntry(worshipperId, entryId);
    entry.isDeleted = true;
    entry.isCurrent = false;
    entry.updatedBy = actorId;
    await entry.save();
  }

  private async findConsultation(id: string): Promise<ConsultationDocument> {
    this.validateId(id, 'Consultation');
    const consultation = await this.consultationModel
      .findOne({ _id: id, isDeleted: { $ne: true } })
      .exec();
    if (!consultation) {
      throw new NotFoundException('Consultation not found');
    }
    return consultation;
  }

  private async findRequest(
    consultationId: string,
    requestId: string,
  ): Promise<ConsultationRequestDocument> {
    const consultation = await this.findConsultation(consultationId);
    this.validateId(requestId, 'Request');
    const request = await this.requestModel
      .findOne({
        _id: requestId,
        consultationId: consultation._id,
        isDeleted: { $ne: true },
      })
      .exec();
    if (!request) {
      throw new NotFoundException('Consultation request not found');
    }
    return request;
  }

  private async findPrescription(
    consultationId: string,
    prescriptionId: string,
  ): Promise<PrescriptionDocument> {
    const consultation = await this.findConsultation(consultationId);
    this.validateId(prescriptionId, 'Prescription');
    const prescription = await this.prescriptionModel
      .findOne({
        _id: prescriptionId,
        consultationId: consultation._id,
        isDeleted: { $ne: true },
      })
      .exec();
    if (!prescription) {
      throw new NotFoundException('Prescription not found');
    }
    return prescription;
  }

  private async findMedicalHistoryEntry(
    worshipperId: string,
    entryId: string,
  ): Promise<MedicalHistoryEntryDocument> {
    const worshipper = await this.findWorshipper(worshipperId);
    this.validateId(entryId, 'Medical history entry');
    const entry = await this.historyModel
      .findOne({
        _id: entryId,
        worshipperId: worshipper._id,
        isDeleted: { $ne: true },
      })
      .exec();
    if (!entry) {
      throw new NotFoundException('Medical history entry not found');
    }
    return entry;
  }

  private async findWorshipper(id: string) {
    this.validateId(id, 'Worshipper');
    const worshipper = await this.worshipperModel
      .findOne({ _id: id, isDeleted: { $ne: true } })
      .select('_id')
      .exec();
    if (!worshipper) {
      throw new NotFoundException('Worshipper not found');
    }
    return worshipper;
  }

  private validateConsultationTransition(
    from: ConsultationStatus,
    to: ConsultationStatus,
  ): void {
    const valid =
      (from === 'in_progress' && (to === 'completed' || to === 'cancelled')) ||
      from === to;
    if (!valid) {
      throw new ConflictException(
        `Cannot transition consultation from ${from} to ${to}`,
      );
    }
  }

  private validateRequestTransition(
    from: ConsultationRequestStatus,
    to: ConsultationRequestStatus,
  ): void {
    const valid =
      from === to ||
      (from === 'requested' &&
        (to === 'in_progress' || to === 'completed' || to === 'cancelled')) ||
      (from === 'in_progress' && (to === 'completed' || to === 'cancelled'));
    if (!valid) {
      throw new ConflictException(
        `Cannot transition request from ${from} to ${to}`,
      );
    }
  }

  private validateRequestDetails(
    type: ConsultationRequestType,
    details: ConsultationRequestDetails,
  ): Record<string, unknown> {
    if (!details || typeof details !== 'object' || Array.isArray(details)) {
      throw new BadRequestException('Request details must be an object');
    }
    const values = details as Record<string, unknown>;

    if (type === 'laboratory') {
      return {
        testName: this.validateRequiredText(values.testName, 'Test name', 200),
        specimen: this.validateOptionalText(values.specimen, 'Specimen', 200),
        clinicalIndication: this.validateOptionalText(
          values.clinicalIndication,
          'Clinical indication',
          2000,
        ),
      };
    }

    if (type === 'injection') {
      return {
        medicationName: this.validateRequiredText(
          values.medicationName,
          'Medication name',
          200,
        ),
        dose: this.validateRequiredText(values.dose, 'Dose', 200),
        route: this.validateRequiredText(values.route, 'Route', 100),
        site: this.validateOptionalText(values.site, 'Site', 200),
      };
    }

    if (type === 'vital_signs') {
      const numericFields = [
        'systolicBloodPressureMmHg',
        'diastolicBloodPressureMmHg',
        'heartRateBpm',
        'respiratoryRatePerMinute',
        'temperatureCelsius',
        'oxygenSaturationPercent',
        'weightKg',
        'heightCm',
      ] as const;
      const measurements: Record<string, number> = {};
      for (const field of numericFields) {
        if (values[field] !== undefined) {
          if (
            typeof values[field] !== 'number' ||
            !Number.isFinite(values[field])
          ) {
            throw new BadRequestException(`${field} must be a finite number`);
          }
          measurements[field] = values[field];
        }
      }
      if (Object.keys(measurements).length === 0) {
        throw new BadRequestException(
          'At least one vital-sign measurement is required',
        );
      }
      return {
        ...measurements,
        notes: this.validateOptionalText(values.notes, 'Notes', 1000),
      };
    }

    throw new BadRequestException('Unsupported consultation request type');
  }

  private validateHistoryType(type: MedicalHistoryType): void {
    if (
      !['condition', 'allergy', 'surgery', 'current_medication'].includes(type)
    ) {
      throw new BadRequestException('Unsupported medical history type');
    }
  }

  private validateRecord(
    value: Record<string, unknown>,
    field: string,
  ): Record<string, unknown> {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      throw new BadRequestException(`${field} must be an object`);
    }
    return value;
  }

  private validateRequiredText(
    value: unknown,
    field: string,
    maxLength: number,
  ): string {
    if (typeof value !== 'string' || value.trim().length === 0) {
      throw new BadRequestException(`${field} must be a non-empty string`);
    }
    if (value.trim().length > maxLength) {
      throw new BadRequestException(
        `${field} must be at most ${maxLength} characters`,
      );
    }
    return value.trim();
  }

  private validateOptionalText(
    value: unknown,
    field: string,
    maxLength: number,
  ): string | undefined {
    if (value === undefined) {
      return undefined;
    }
    if (typeof value !== 'string' || value.trim().length > maxLength) {
      throw new BadRequestException(
        `${field} must be a string of at most ${maxLength} characters`,
      );
    }
    return value.trim();
  }

  private validateId(id: string, field: string): void {
    if (typeof id !== 'string' || !Types.ObjectId.isValid(id)) {
      throw new BadRequestException(`Invalid ${field} ID`);
    }
  }

  private isDuplicateKeyError(error: unknown): boolean {
    return (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 11000
    );
  }
}
