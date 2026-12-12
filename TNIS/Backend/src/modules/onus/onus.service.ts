import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { AssetsService } from 'src/modules/assets/assets.service';
import { Customer } from 'src/modules/customers/entities/customer.entity';
import { CreateOnuDto } from './dto/create-onu.dto';
import { UpdateOnuDto } from './dto/update-onu.dto';
import { Onu } from './entities/onu.entity';
import { CustomerCodeService } from '../customers/providers/customer-code.service';
import { DataSource } from 'typeorm';
import { OnuPort } from './entities/onu-port.entity';
import { FiberCoreOnuConnection } from '../fiber-core-onu-connections/entities/fiber-core-onu-connection.entity';
@Injectable()
export class OnusService {
  constructor(
    @InjectRepository(Onu)
    private readonly onuRepository: Repository<Onu>,

    private readonly assetsService: AssetsService,

    private readonly customerCodeService: CustomerCodeService,
    
    private readonly dataSource: DataSource,
  ) {}


  private async updatePortCount(
    onuAssetId: string,
    portCount: number,
    manager: EntityManager,
  ): Promise<void> {
    const portRepository = manager.getRepository(OnuPort);

    const existingPorts = await portRepository.find({
      where: { onuAssetId },
      relations: {
        connections: true,
      },
      order: {
        portNumber: 'ASC',
      },
    });

    const currentCount = existingPorts.length;

    // No change required
    if (portCount === currentCount) {
      return;
    }

    // Increase port count
    if (portCount > currentCount) {
      const newPorts = Array.from(
        { length: portCount - currentCount },
        (_, index) =>
          portRepository.create({
            onuAssetId,
            portNumber: currentCount + index + 1,
          }),
      );

      await portRepository.save(newPorts);
      return;
    }

    // Decrease port count
    const portsToRemove = existingPorts.filter(
      (port) => port.portNumber > portCount,
    );

    const connectedPorts = portsToRemove.filter(
      (port) => port.connections.length > 0,
    );

    if (connectedPorts.length > 0) {
      throw new BadRequestException(
        `Cannot reduce ONU port count. Ports ${connectedPorts
          .map((port) => port.portNumber)
          .join(', ')} have connection records.`,
      );
    }

    await portRepository.remove(portsToRemove);
  }

  async create(
    dto: CreateOnuDto,
    userId: string,
  ): Promise<Onu> {
    const result = await this.dataSource.transaction(
      async (manager) => {
        return this.createInternal(
          dto,
          userId,
          manager,
        );
      },
    );

    return this.findOne(result.assetId);
  }

  async createInternal(
    dto: CreateOnuDto,
    userId: string,
    manager: EntityManager,
  ): Promise<Onu> {

        const customerRepository = manager.getRepository(Customer);

        let customerId: string;

        // =================================================
        //  1. Use an existing customer
        // =================================================
        
        if (dto.customerId) {
          const existingCustomer =
            await customerRepository.findOne({
              where: {
                id: dto.customerId,
              },
            });

          if (!existingCustomer) {
            throw new NotFoundException(
              `Customer with ID ${dto.customerId} not found.`,
            );
          }

          customerId = existingCustomer.id;
        }

        // =================================================
        //  2. Create a new customer
        // =================================================
        else if (dto.customer) {
          const customerCode = await this.customerCodeService.generateCode(manager);

          const newCustomer = customerRepository.create({
              customerCode,
              name: dto.customer.name,
              phone: dto.customer.phone ?? null,
              email: dto.customer.email ?? null,
              address: dto.customer.address ?? null,
              description: dto.customer.description ?? null,
            });

          const savedCustomer = await customerRepository.save(newCustomer);

          customerId = savedCustomer.id;
        }

        // =================================================
        // 3. Neither customerId nor customer was provided
        // =================================================

        else {
          throw new BadRequestException(
            'Either customerId or customer must be provided.',
          );
        }

        // =================================================
        // 4. Create the common Asset
        // =================================================

        const asset = await this.assetsService.createInternal(
            {
              parentAssetId: dto.parentAssetId,
              name: dto.name,
              description: dto.description,
              assetTypeId: dto.assetTypeId,
              lifecycleStatusId: dto.lifecycleStatusId,
              conditionId: dto.conditionId,
              manufacturer: dto.manufacturer,
              model: dto.model,
              siteId: dto.siteId,
              assetTag: dto.assetTag,
              serialNumber: dto.serialNumber,
              purchaseDate: dto.purchaseDate,
              installationDate: dto.installationDate,
              warrantyStart: dto.warrantyStart,
              warrantyEnd: dto.warrantyEnd,
              geometry: dto.geometry,
            },
            userId,
            manager,
          );

        // =================================================
        // 5. Create the ONU
        // =================================================

        const onuRepository = manager.getRepository(Onu);

        const onu = onuRepository.create({
          assetId: asset.id,
          customerId,
          macAddressONU: dto.macAddressONU ?? null,
          macAddressRouter: dto.macAddressRouter ?? null,
          ponType: dto.ponType ?? null,
          dataAllowanceGb: dto.dataAllowanceGb ?? null,
          downloadSpeedMbps: dto.downloadSpeedMbps ?? null,
          uploadSpeedMbps: dto.uploadSpeedMbps ?? null,
        });

        const savedOnu = await manager.getRepository(Onu).save(onu);

        const portRepository = manager.getRepository(OnuPort);

        const ports = Array.from(
          { length: dto.portCount },
          (_, index) =>
            portRepository.create({
              onuAssetId: savedOnu.assetId,
              portNumber: index + 1,
            }),
        );

        await portRepository.save(ports);

        return savedOnu;
  }

  async findAll(): Promise<Onu[]> {
    return this.onuRepository.find({
      relations: {
        asset: {
          assetType: true,
          site: true,
          lifecycleStatus: true,
          condition: true,
          parentAsset: {
            assetType: true,
          },
          childAssets: {
            assetType: true,
          },
        },
        customer: true,
      },
    });
  }

  async findOne(id: string): Promise<Onu> {
    const onu = await this.onuRepository.findOne({
      where: { assetId: id },
      relations: {
        asset: {
          assetType: true,
          site: true,
          createdBy: true,
          updatedBy: true,
          lifecycleStatus: true,
          condition: true,
          parentAsset: {
            assetType: true,
          },
          childAssets: {
            assetType: true,
          },
        },
        ports: true,
        customer: true,
      },
    });

    if (!onu) {
      throw new NotFoundException(
        `ONu with ID ${id} not found.`,
      );
    }

    return onu;
  }


  async findPorts(id: string): Promise<any> {
    const onuRepository = this.dataSource.getRepository(Onu);
    const connectionRepository = this.dataSource.getRepository(FiberCoreOnuConnection);

    // ========================================================
    // 1. Find ONU and its ports
    // ========================================================

    const onu = await onuRepository.findOne({
      where: {
        assetId: id,
      },
      relations: {
        ports: true,
      },
    });

    if (!onu) {
      throw new NotFoundException(
        `ONU with ID ${id} not found.`,
      );
    }

    // ========================================================
    // 2. Find active Fiber Core connections
    // ========================================================

    const connections = await connectionRepository.find({
      where: {
        onuPort: {
          onuAssetId: id,
        },
        status: {
          code: 'ACTIVE',
        },
      },
      relations: {
        status: true,
        onuPort: true,
        fiberCore: {
          fiberCable: {
            asset: true,
          },
          status: true,
        },
      },
    });

    // ========================================================
    // 3. Map connections by ONU Port ID
    // ========================================================

    const connectionByPortId = new Map(
      connections.map((connection) => [
        connection.onuPortId,
        connection,
      ]),
    );

    // ========================================================
    // 4. Build port details
    // ========================================================

    const ports = onu.ports.map((port) => {
      const connection = connectionByPortId.get(port.id);

      if (!connection) {
        return {
          id: port.id,
          onuAssetId: port.onuAssetId,
          portNumber: port.portNumber,
          status: 'AVAILABLE',
          connection: null,
        };
      }

      return {
        id: port.id,
        onuAssetId: port.onuAssetId,
        portNumber: port.portNumber,
        status: 'USED',

        connection: {
          id: connection.id,
          fiberCoreId: connection.fiberCoreId,
          fiberCoreSide: connection.fiberCoreSide,
          status: connection.status.code,
          description: connection.description,

          fiberCableId: connection.fiberCore.fiberCableId,
          fiberCableCode: connection.fiberCore.fiberCable.asset?.code,
          coreNumber: connection.fiberCore.coreNumber,
          fiberCoreStatus: connection.fiberCore.status,
        },
      };
    });

    // ========================================================
    // 5. Return port details
    // ========================================================

    return {
      onuAssetId: onu.assetId,
      ports,
      portCount: ports.length,
      usedPortCount: ports.filter(
        (port) => port.status === 'USED',
      ).length,
      availablePortCount: ports.filter(
        (port) => port.status === 'AVAILABLE',
      ).length,
    };
  }


  async update(
    id: string,
    dto: UpdateOnuDto,
    userId: string,
  ): Promise<Onu> {
    return this.onuRepository.manager.transaction(
      async (manager) => {
        const onuRepository = manager.getRepository(Onu);

        const customerRepository = manager.getRepository(Customer);

        const onu = await onuRepository.findOne({
          where: { assetId: id },
        });

        if (!onu) {
          throw new NotFoundException(
            `ONU with ID ${id} not found.`,
          );
        }

        if (dto.customerId !== undefined) {
          const customer =
            await customerRepository.findOne({
              where: {
                id: dto.customerId,
              },
            });

          if (!customer) {
            throw new NotFoundException(
              `Customer with ID ${dto.customerId} not found.`,
            );
          }

          onu.customerId = dto.customerId;
        }

        await this.assetsService.updateInternal(
          onu.assetId,
          {
            parentAssetId: dto.parentAssetId,
            name: dto.name,
            description: dto.description,
            assetTag: dto.assetTag,
            serialNumber: dto.serialNumber,
            purchaseDate: dto.purchaseDate,
            installationDate: dto.installationDate,
            warrantyStart: dto.warrantyStart,
            warrantyEnd: dto.warrantyEnd,
            geometry: dto.geometry,
            manufacturer: dto.manufacturer,
            model: dto.model,
            lifecycleStatusId: dto.lifecycleStatusId,
            conditionId: dto.conditionId,
            siteId: dto.siteId,
          },
          userId,
          manager,
        );

        if (dto.macAddressONU !== undefined) {
          onu.macAddressONU = dto.macAddressONU;
        }

        if (dto.macAddressRouter !== undefined) {
          onu.macAddressRouter = dto.macAddressRouter;
        }

        if (dto.ponType !== undefined) {
          onu.ponType = dto.ponType;
        }

        if (dto.downloadSpeedMbps !== undefined) {
          onu.downloadSpeedMbps = dto.downloadSpeedMbps;
        }

        if (dto.uploadSpeedMbps !== undefined) {
          onu.uploadSpeedMbps = dto.uploadSpeedMbps;
        }

        if (dto.dataAllowanceGb !== undefined) {
          onu.dataAllowanceGb = dto.dataAllowanceGb;
        }

        if (dto.portCount !== undefined) {
          await this.updatePortCount(
            id,
            dto.portCount,
            manager,
          );
        }
        
        return onuRepository.save(onu);
      },
    );
  }

  async remove(id: string): Promise<{ message: string }> {
    const onu = await this.onuRepository.findOne({
      where: { assetId: id },
    });

    if (!onu) {
      throw new NotFoundException(
        `ONU with Asset ID ${id} not found.`,
      );
    }

    await this.assetsService.remove(id);

    return {
      message: `ONU with Asset ID ${id} deleted successfully.`,
    };
  }
}